mod identity;
mod tools;
mod web;
use axum::{
    Json, Router,
    extract::{Path, Request, State},
    http::{HeaderMap, StatusCode as Status},
    response::{
        IntoResponse, Response,
        sse::{Event, KeepAlive, Sse},
    },
    routing::{get, post},
};
use rmcp::transport::streamable_http_server::{
    StreamableHttpServerConfig, StreamableHttpService, session::local::LocalSessionManager,
};
use serde_json::{Value, json};
use sqlx::PgPool;
use std::{convert::Infallible, env};
use tokio::sync::broadcast;
use uuid::Uuid;

#[derive(Clone)]
struct App {
    db: PgPool,
    events: broadcast::Sender<(Uuid, Uuid)>,
}
fn internal(error: sqlx::Error) -> Status {
    eprintln!("Database error: {error}");
    Status::INTERNAL_SERVER_ERROR
}
fn bearer(h: &HeaderMap) -> Result<&str, Status> {
    h.get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .ok_or(Status::UNAUTHORIZED)
}
impl App {
    async fn actor(&self, h: &HeaderMap) -> Result<Uuid, Status> {
        let token = bearer(h)?;
        sqlx::query_scalar("select actor from credentials where digest=sha256($1)")
            .bind(token.as_bytes())
            .fetch_optional(&self.db)
            .await
            .map_err(internal)?
            .ok_or(Status::UNAUTHORIZED)
    }
    async fn read(
        &self,
        actor: Uuid,
        id: Uuid,
        revision: Option<i32>,
    ) -> sqlx::Result<Option<Value>> {
        sqlx::query_scalar("select json_build_object('id',id,'title',title,'body',body,'revision',revision) from versions where owner_id=$1 and id=$2 and ($3::int is null or revision=$3) order by revision desc limit 1").bind(actor).bind(id).bind(revision).fetch_optional(&self.db).await
    }
}
#[derive(serde::Deserialize)]
struct Signup {
    invite: Option<Uuid>,
}
async fn signup(
    State(app): State<App>,
    Json(input): Json<Signup>,
) -> Result<(Status, Json<Value>), Status> {
    let mut tx = app.db.begin().await.map_err(internal)?;
    let id = Uuid::new_v4();
    let token = Uuid::new_v4().to_string();
    if let Some(invite) = input.invite {
        sqlx::query("delete from invitations where token=$1 and expires<=now()")
            .bind(invite)
            .execute(&mut *tx)
            .await
            .map_err(internal)?;
    }
    if !sqlx::query_scalar::<_, bool>("select register_user($1,$2)")
        .bind(id)
        .bind(input.invite)
        .fetch_one(&mut *tx)
        .await
        .map_err(internal)?
    {
        return Err(Status::FORBIDDEN);
    }
    sqlx::query("insert into credentials values(sha256($1),$2)")
        .bind(token.as_bytes())
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(internal)?;
    tx.commit().await.map_err(internal)?;
    Ok((Status::CREATED, Json(json!({"id":id,"token":token}))))
}
async fn mcp(State(app): State<App>, req: Request) -> Result<Response, Status> {
    let actor = app.mcp_actor(req.headers()).await?;
    let mut config = StreamableHttpServerConfig::default();
    if let Ok(host) = env::var("MASUNQ_HOST") {
        config.allowed_hosts.push(host);
    }
    let service = StreamableHttpService::new(
        move || Ok(tools::Workspace::new(app.clone(), actor)),
        LocalSessionManager::default().into(),
        config
            .with_legacy_session_mode(false)
            .with_json_response(true),
    );
    Ok(service.handle(req).await.into_response())
}
async fn artifact(
    State(app): State<App>,
    h: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<Value>, Status> {
    app.read(app.actor(&h).await?, id, None)
        .await
        .map_err(internal)?
        .map(Json)
        .ok_or(Status::NOT_FOUND)
}
async fn live(State(app): State<App>, h: HeaderMap) -> Result<Response, Status> {
    let actor = app.actor(&h).await?;
    let mut events = app.events.subscribe();
    let stream = async_stream::stream! {
    while let Ok((owner,id))=events.recv().await {
    if owner==actor {yield Ok::<_,Infallible>(Event::default().data(id.to_string()));}
    }
    };
    Ok(Sse::new(stream)
        .keep_alive(KeepAlive::default())
        .into_response())
}
async fn starters() -> Json<Value> {
    Json(json!([
     {"name":"Workbench","markdown":include_str!("../styles/Workbench.md")},
     {"name":"Index","markdown":include_str!("../styles/Index.md")},
     {"name":"Ink","markdown":include_str!("../styles/Ink.md")},
     {"name":"Spearmint","markdown":include_str!("../styles/Spearmint.md")}
    ]))
}
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let db = PgPool::connect(&env::var("DATABASE_URL")?).await?;
    let mut tx = db.begin().await?;
    sqlx::query("select pg_advisory_xact_lock(6392747)")
        .execute(&mut *tx)
        .await?;
    for (table, ddl) in [
        ("registration", include_str!("../db/schema.sql")),
        ("credentials", include_str!("../db/workspace.sql")),
        ("instance_owner", include_str!("../db/identity.sql")),
    ] {
        if sqlx::query_scalar::<_, bool>("select to_regclass($1) is null")
            .bind(table)
            .fetch_one(&mut *tx)
            .await?
        {
            sqlx::raw_sql(ddl).execute(&mut *tx).await?;
        }
    }
    identity::configure(&mut tx, env::var("MASUNQ_ADMIN_KEY").ok()).await?;
    if let Ok(mode) = env::var("REGISTRATION_MODE") {
        sqlx::query("update registration set mode=$1")
            .bind(mode)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    let routes = Router::new()
        .route("/", get(web::index))
        .route("/live", get(web::index))
        .route("/s/{link}", get(web::index))
        .route("/a/{id}", get(web::index))
        .route("/api/me", get(web::me))
        .route("/api/admin", get(identity::settings).post(identity::policy))
        .route("/api/admin/invites", post(identity::invite))
        .route(
            "/api/admin/invites/{id}",
            axum::routing::delete(identity::cancel),
        )
        .route("/api/agents", get(identity::agents).post(identity::create))
        .route("/api/agents/{id}", axum::routing::delete(identity::revoke))
        .route("/api/snapshots/{id}", get(web::links).post(web::publish))
        .route("/api/public/{link}", get(web::public).delete(web::revoke))
        .route("/api/styles/{id}/share", post(web::share))
        .route("/api/starters", get(starters))
        .route("/mcp", post(mcp))
        .route("/api/users", post(signup))
        .route("/api/artifacts/{id}", get(artifact))
        .route("/api/events", get(live))
        .with_state(App {
            db,
            events: broadcast::channel(128).0,
        });
    let listener =
        tokio::net::TcpListener::bind(env::var("BIND").unwrap_or_else(|_| "127.0.0.1:8181".into()))
            .await?;
    println!("http://{}", listener.local_addr()?);
    let routes = routes.layer(axum::middleware::map_response(
        |mut r: Response| async move {
            r.headers_mut().insert(
                "cache-control",
                axum::http::HeaderValue::from_static("no-store"),
            );
            r.headers_mut().insert(
                "referrer-policy",
                axum::http::HeaderValue::from_static("no-referrer"),
            );
            r.headers_mut().insert(
                "x-content-type-options",
                axum::http::HeaderValue::from_static("nosniff"),
            );
            r
        },
    ));
    axum::serve(listener, routes).await?;
    Ok(())
}
