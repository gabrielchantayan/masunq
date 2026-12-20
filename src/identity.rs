use super::{App, internal};
use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode as Status},
};
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

impl App {
    pub async fn is_owner(&self, id: Uuid) -> Result<bool, Status> {
        sqlx::query_scalar("select exists(select from instance_owner where actor=$1)")
            .bind(id)
            .fetch_one(&self.db)
            .await
            .map_err(internal)
    }
    async fn admin(&self, h: &HeaderMap) -> Result<(), Status> {
        if self.is_owner(self.actor(h).await?).await? {
            Ok(())
        } else {
            Err(Status::FORBIDDEN)
        }
    }
    pub async fn mcp_actor(&self, h: &HeaderMap) -> Result<(Uuid, Uuid, String), Status> {
        let key = super::bearer(h)?;
        sqlx::query_as(
            "update agents set last_used=now() where digest=sha256($1) returning actor,id,name",
        )
        .bind(key.as_bytes())
        .fetch_optional(&self.db)
        .await
        .map_err(internal)?
        .ok_or(Status::UNAUTHORIZED)
    }
}
pub async fn users(State(app): State<App>, h: HeaderMap) -> Result<Json<Vec<Value>>, Status> {
    app.admin(&h).await?;
    let users=sqlx::query_scalar("select json_build_object('id',a.actor,'username',a.username,'display_name',a.display_name,'admin',o.actor is not null) from accounts a left join instance_owner o using(actor) order by a.username").fetch_all(&app.db).await.map_err(internal)?;
    Ok(Json(users))
}
pub async fn settings(State(app): State<App>, h: HeaderMap) -> Result<Json<Value>, Status> {
    app.admin(&h).await?;
    let v:Value=sqlx::query_scalar("select json_build_object('mode',mode,'users',(select count(*) from users),'invites',(select coalesce(json_agg(token),'[]') from invitations where expires>now())) from registration").fetch_one(&app.db).await.map_err(internal)?;
    Ok(Json(v))
}
#[derive(Deserialize)]
pub struct Policy {
    mode: String,
}
pub async fn policy(
    State(app): State<App>,
    h: HeaderMap,
    Json(p): Json<Policy>,
) -> Result<Status, Status> {
    app.admin(&h).await?;
    if !matches!(p.mode.as_str(), "closed" | "open" | "invite-only") {
        return Err(Status::BAD_REQUEST);
    }
    sqlx::query("update registration set mode=$1")
        .bind(p.mode)
        .execute(&app.db)
        .await
        .map_err(internal)?;
    Ok(Status::NO_CONTENT)
}
pub async fn invite(State(app): State<App>, h: HeaderMap) -> Result<Json<Value>, Status> {
    app.admin(&h).await?;
    let token: Uuid = sqlx::query_scalar("insert into invitations default values returning token")
        .fetch_one(&app.db)
        .await
        .map_err(internal)?;
    Ok(Json(json!({"invite":token})))
}
pub async fn cancel(
    State(app): State<App>,
    h: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Status, Status> {
    app.admin(&h).await?;
    sqlx::query("delete from invitations where token=$1")
        .bind(id)
        .execute(&app.db)
        .await
        .map_err(internal)?;
    Ok(Status::NO_CONTENT)
}
pub async fn agents(State(app): State<App>, h: HeaderMap) -> Result<Json<Vec<Value>>, Status> {
    Ok(Json(sqlx::query_scalar("select json_build_object('id',id,'name',name,'last_used',last_used) from agents where actor=$1 order by name").bind(app.actor(&h).await?).fetch_all(&app.db).await.map_err(internal)?))
}
#[derive(Deserialize)]
pub struct Agent {
    name: String,
}
pub async fn create(
    State(app): State<App>,
    h: HeaderMap,
    Json(agent): Json<Agent>,
) -> Result<Json<Value>, Status> {
    let name = agent.name.trim();
    if name.is_empty() || name.chars().count() > 80 {
        return Err(Status::BAD_REQUEST);
    }
    let token = Uuid::new_v4().to_string();
    let id: Uuid = sqlx::query_scalar(
        "insert into agents(actor,name,digest) values($1,$2,sha256($3)) returning id",
    )
    .bind(app.actor(&h).await?)
    .bind(name)
    .bind(token.as_bytes())
    .fetch_one(&app.db)
    .await
    .map_err(|e| {
        if e.as_database_error()
            .is_some_and(|d| d.is_unique_violation())
        {
            Status::CONFLICT
        } else {
            internal(e)
        }
    })?;
    Ok(Json(json!({"id":id,"token":token})))
}
pub async fn revoke(
    State(app): State<App>,
    h: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Status, Status> {
    let result = sqlx::query("delete from agents where actor=$1 and id=$2")
        .bind(app.actor(&h).await?)
        .bind(id)
        .execute(&app.db)
        .await
        .map_err(internal)?;
    if result.rows_affected() == 0 {
        return Err(Status::NOT_FOUND);
    }
    Ok(Status::NO_CONTENT)
}
