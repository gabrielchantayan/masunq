use super::{App, internal};
use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode as Status},
    response::Html,
};
use serde_json::{Value, json};
use uuid::Uuid;

pub async fn index() -> Result<Html<String>, Status> {
    std::fs::read_to_string("web/dist/index.html")
        .map(Html)
        .map_err(|_| Status::SERVICE_UNAVAILABLE)
}
#[derive(serde::Deserialize)]
pub struct Publish {
    revision: i32,
    #[serde(default)]
    follow_latest: bool,
}
pub async fn publish(
    State(app): State<App>,
    h: HeaderMap,
    Path(id): Path<Uuid>,
    Json(p): Json<Publish>,
) -> Result<Json<Value>, Status> {
    let actor = app.actor(&h).await?;
    let query = if p.follow_latest {
        sqlx::query_scalar("select publish_latest($1,$2)")
            .bind(actor)
            .bind(id)
    } else {
        sqlx::query_scalar("select publish_snapshot($1,$2,$3)")
            .bind(actor)
            .bind(id)
            .bind(p.revision)
    };
    let link: Option<Uuid> = query.fetch_one(&app.db).await.map_err(internal)?;
    Ok(Json(json!({"link":link.ok_or(Status::CONFLICT)?})))
}
pub async fn public(State(app): State<App>, Path(link): Path<Uuid>) -> Result<Json<Value>, Status> {
    let v: Value = sqlx::query_scalar("select row_to_json(s) from read_snapshot($1) s")
        .bind(link)
        .fetch_optional(&app.db)
        .await
        .map_err(internal)?
        .ok_or(Status::NOT_FOUND)?;
    Ok(Json(v))
}
pub async fn revoke(
    State(app): State<App>,
    h: HeaderMap,
    Path(link): Path<Uuid>,
) -> Result<Status, Status> {
    let ok: bool = sqlx::query_scalar("select revoke_snapshot($1,$2)")
        .bind(app.actor(&h).await?)
        .bind(link)
        .fetch_one(&app.db)
        .await
        .map_err(internal)?;
    Ok(if ok {
        Status::NO_CONTENT
    } else {
        Status::NOT_FOUND
    })
}
pub async fn links(
    State(app): State<App>,
    h: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<Vec<Value>>, Status> {
    Ok(Json(sqlx::query_scalar("select json_build_object('link',token,'revision',s.revision) from snapshots s join artifacts a on a.id=s.artifact_id where a.owner_id=$1 and a.id=$2").bind(app.actor(&h).await?).bind(id).fetch_all(&app.db).await.map_err(internal)?))
}
#[derive(serde::Deserialize)]
pub struct Grant {
    recipient: Uuid,
    enabled: bool,
}
pub async fn share(
    State(app): State<App>,
    h: HeaderMap,
    Path(id): Path<Uuid>,
    Json(grant): Json<Grant>,
) -> Result<Status, Status> {
    let ok: bool = sqlx::query_scalar("select share_style($1,$2,$3,$4)")
        .bind(app.actor(&h).await?)
        .bind(id)
        .bind(grant.recipient)
        .bind(grant.enabled)
        .fetch_one(&app.db)
        .await
        .map_err(|e| {
            if e.as_database_error()
                .is_some_and(|d| d.is_foreign_key_violation())
            {
                Status::NOT_FOUND
            } else {
                internal(e)
            }
        })?;
    Ok(if ok {
        Status::NO_CONTENT
    } else {
        Status::NOT_FOUND
    })
}
