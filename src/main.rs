mod auth;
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
    host: Option<String>,
    secure: bool,
    setup: Option<String>,
    dummy: String,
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
    async fn read(
        &self,
        actor: Uuid,
        id: Uuid,
        revision: Option<i32>,
    ) -> sqlx::Result<Option<Value>> {
        sqlx::query_scalar("select json_build_object('id',id,'title',title,'body',body,'revision',revision) from versions where owner_id=$1 and id=$2 and ($3::int is null or revision=$3) order by revision desc limit 1").bind(actor).bind(id).bind(revision).fetch_optional(&self.db).await
    }
}
async fn mcp(State(app): State<App>, req: Request) -> Result<Response, Status> {
    let actor = if req.uri().path() == "/api/tools" {
        app.actor(req.headers()).await?
    } else {
        app.mcp_actor(req.headers()).await?
    };
    let mut config = StreamableHttpServerConfig::default();
    if let Some(host) = app.host.clone() {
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
    if owner==actor {if app.actor(&h).await.ok()!=Some(actor){break} yield Ok::<_,Infallible>(Event::default().data(id.to_string()));}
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
        ("history", include_str!("../db/workspace.sql")),
        ("instance_owner", include_str!("../db/identity.sql")),
        ("accounts", include_str!("../db/accounts.sql")),
    ] {
        if sqlx::query_scalar::<_, bool>("select to_regclass($1) is null")
            .bind(table)
            .fetch_one(&mut *tx)
            .await?
        {
            sqlx::raw_sql(ddl).execute(&mut *tx).await?;
        }
    }
    let setup = env::var("MASUNQ_SETUP_TOKEN").ok();
    if setup
        .as_ref()
        .is_some_and(|s| s.len() < 32 || !s.bytes().all(|b| b.is_ascii_graphic()))
    {
        return Err("Use a random setup token of at least 32 characters".into());
    }
    if setup.is_none()
        && !sqlx::query_scalar::<_, bool>(
            "select exists(select from instance_owner join accounts using(actor))",
        )
        .fetch_one(&mut *tx)
        .await?
    {
        return Err("Set MASUNQ_SETUP_TOKEN for the initial owner setup".into());
    }
    if let Ok(mode) = env::var("REGISTRATION_MODE") {
        sqlx::query("update registration set mode=$1")
            .bind(mode)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    let host = env::var("MASUNQ_HOST").ok();
    let secure = host
        .as_deref()
        .is_some_and(|h| !matches!(h, "localhost" | "127.0.0.1" | "[::1]"));
    let app = App {
        db,
        setup,
        host,
        secure,
        dummy: auth::dummy().await,
        events: broadcast::channel(128).0,
    };
    let routes = Router::new()
        .route("/", get(web::index))
        .route("/live", get(web::index))
        .route("/s/{link}", get(web::index))
        .route("/a/{id}", get(web::index))
        .route("/api/me", get(auth::me).post(auth::profile))
        .route("/api/auth", get(auth::info))
        .route("/api/setup", post(auth::setup))
        .route("/api/login", post(auth::login))
        .route("/api/logout", post(auth::logout))
        .route("/api/sessions", get(auth::sessions))
        .route("/api/sessions/{id}", axum::routing::delete(auth::revoke))
        .route("/api/password", post(auth::password))
        .route("/api/tools", post(mcp))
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
        .route("/api/users", post(auth::signup))
        .route("/api/artifacts/{id}", get(artifact))
        .route("/api/events", get(live))
        .layer(axum::middleware::from_fn_with_state(
            app.clone(),
            auth::protect,
        ))
        .with_state(app);
    let listener =
        tokio::net::TcpListener::bind(env::var("BIND").unwrap_or_else(|_| "127.0.0.1:8181".into()))
            .await?;
    println!("http://{}", listener.local_addr()?);
    let routes = routes.layer(axum::middleware::map_response(
        |mut r: Response| async move {
            r.headers_mut().insert(
                "x-frame-options",
                axum::http::HeaderValue::from_static("DENY"),
            );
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
