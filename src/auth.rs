use super::{App, internal};
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::SaltString};
use axum::{
    Json,
    extract::{Path, Request, State},
    http::{HeaderMap, StatusCode as Status, header},
    middleware::Next,
    response::{IntoResponse, Response},
};
use rand_core::OsRng;
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::{Postgres, Transaction};
use tokio::sync::Semaphore;
use uuid::Uuid;

static HASH_SLOTS: Semaphore = Semaphore::const_new(3);
type Tx<'a> = Transaction<'a, Postgres>;
type Result<T> = std::result::Result<T, Status>;

pub async fn protect(State(app): State<App>, req: Request, next: Next) -> Result<Response> {
    let h = req.headers();
    let host = h
        .get(header::HOST)
        .and_then(|v| v.to_str().ok())
        .ok_or(Status::BAD_REQUEST)?;
    let authority = host
        .parse::<axum::http::uri::Authority>()
        .map_err(|_| Status::BAD_REQUEST)?;
    let local = matches!(authority.host(), "localhost" | "127.0.0.1" | "[::1]");
    if !(local || app.host.as_deref() == Some(authority.host()) || app.is_lan(h)) {
        return Err(Status::FORBIDDEN);
    }
    if req.method() != axum::http::Method::GET && req.uri().path().starts_with("/api/") {
        if h.get("x-masunq").is_none_or(|v| v != "1") {
            return Err(Status::FORBIDDEN);
        }
        if let Some(origin) = h.get(header::ORIGIN) {
            let expected = format!(
                "{}://{host}",
                if !app.secure || app.is_lan(h) {
                    "http"
                } else {
                    "https"
                }
            );
            if origin != expected.as_str() {
                return Err(Status::FORBIDDEN);
            }
        }
    }
    Ok(next.run(req).await)
}

fn session(h: &HeaderMap) -> Result<&str> {
    h.get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|pair| pair.trim().strip_prefix("masunq_session="))
        .ok_or(Status::UNAUTHORIZED)
}
impl App {
    pub async fn actor(&self, h: &HeaderMap) -> Result<Uuid> {
        sqlx::query_scalar("select actor from sessions where digest=sha256($1) and expires>now()")
            .bind(session(h)?.as_bytes())
            .fetch_optional(&self.db)
            .await
            .map_err(internal)?
            .ok_or(Status::UNAUTHORIZED)
    }
    fn is_lan(&self, h: &HeaderMap) -> bool {
        self.lan_host.as_deref().is_some_and(|lan| {
            h.get(header::HOST)
                .is_some_and(|host| host.as_bytes().eq_ignore_ascii_case(lan.as_bytes()))
        })
    }
    fn cookie(&self, h: &HeaderMap, value: &str, ttl: Option<i32>) -> String {
        let mut s = format!("masunq_session={value}; Path=/; HttpOnly; SameSite=Strict");
        if self.secure && !self.is_lan(h) {
            s.push_str("; Secure")
        }
        if let Some(seconds) = ttl {
            s.push_str(&format!("; Max-Age={seconds}"))
        }
        s
    }
    async fn issue(
        &self,
        mut tx: Tx<'_>,
        h: &HeaderMap,
        actor: Uuid,
        remember: bool,
        status: Status,
    ) -> Result<Response> {
        let token = Uuid::new_v4().to_string();
        let device: String = h
            .get(header::USER_AGENT)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("Browser")
            .chars()
            .take(160)
            .collect();
        let ttl: i32 = if remember { 30 * 86400 } else { 12 * 3600 };
        sqlx::query("delete from sessions where actor=$1 and expires<=now()")
            .bind(actor)
            .execute(&mut *tx)
            .await
            .map_err(internal)?;
        sqlx::query("insert into sessions(digest,actor,device,expires) values(sha256($1),$2,$3,now()+$4::int*interval '1 second')").bind(token.as_bytes()).bind(actor).bind(device).bind(ttl).execute(&mut *tx).await.map_err(internal)?;
        tx.commit().await.map_err(internal)?;
        Ok((
            status,
            [(
                header::SET_COOKIE,
                self.cookie(h, &token, remember.then_some(ttl)),
            )],
            Json(json!({"id":actor})),
        )
            .into_response())
    }
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    let permit = HASH_SLOTS
        .try_acquire()
        .map_err(|_| Status::TOO_MANY_REQUESTS)?;
    tokio::task::spawn_blocking(move || {
        let _permit = permit;
        work()
    })
    .await
    .map_err(|_| Status::INTERNAL_SERVER_ERROR)?
}
async fn hash(password: String) -> Result<String> {
    if !(8..=256).contains(&password.len()) {
        return Err(Status::BAD_REQUEST);
    }
    blocking(move || {
        Argon2::default()
            .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
            .map(|v| v.to_string())
            .map_err(|_| Status::INTERNAL_SERVER_ERROR)
    })
    .await
}
async fn verify(password: String, encoded: String) -> Result<bool> {
    if password.len() > 256 {
        return Err(Status::BAD_REQUEST);
    }
    blocking(move || {
        let parsed = PasswordHash::new(&encoded).map_err(|_| Status::INTERNAL_SERVER_ERROR)?;
        Ok(Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok())
    })
    .await
}
fn email(input: Option<String>) -> Result<Option<String>> {
    let Some(email) = input.filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    if email.len() > 254
        || email.contains(char::is_whitespace)
        || !email
            .split_once('@')
            .is_some_and(|(a, b)| !a.is_empty() && !b.is_empty() && !b.contains('@'))
    {
        return Err(Status::BAD_REQUEST);
    }
    Ok(Some(email))
}
#[derive(Deserialize)]
pub struct Registration {
    username: String,
    password: String,
    email: Option<String>,
    invite: Option<Uuid>,
    #[serde(default)]
    remember: bool,
}
pub async fn info(State(app): State<App>) -> Result<Json<Value>> {
    let (mode,needed):(String,bool)=sqlx::query_as("select mode,not exists(select from instance_owner join accounts using(actor)) from registration").fetch_one(&app.db).await.map_err(internal)?;
    Ok(Json(json!({"mode":mode,"setup":needed})))
}
pub async fn setup(
    State(app): State<App>,
    h: HeaderMap,
    Json(input): Json<Registration>,
) -> Result<Response> {
    register(app, h, input, true).await
}
pub async fn signup(
    State(app): State<App>,
    h: HeaderMap,
    Json(input): Json<Registration>,
) -> Result<Response> {
    register(app, h, input, false).await
}
fn username(value: &str) -> Result<String> {
    let name = value.to_ascii_lowercase();
    if !(3..=40).contains(&name.len())
        || !name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
    {
        return Err(Status::BAD_REQUEST);
    }
    Ok(name)
}
async fn register(app: App, h: HeaderMap, input: Registration, owner: bool) -> Result<Response> {
    let name = username(&input.username)?;
    let contact = email(input.email)?;
    let encoded = hash(input.password).await?;
    let mut tx = app.db.begin().await.map_err(internal)?;
    let id = Uuid::new_v4();
    if owner {
        sqlx::query("select singleton from registration for update")
            .execute(&mut *tx)
            .await
            .map_err(internal)?;
        sqlx::query("insert into users values($1)")
            .bind(id)
            .execute(&mut *tx)
            .await
            .map_err(internal)?;
        if sqlx::query("insert into instance_owner(actor) values($1) on conflict do nothing")
            .bind(id)
            .execute(&mut *tx)
            .await
            .map_err(internal)?
            .rows_affected()
            != 1
        {
            return Err(Status::CONFLICT);
        }
    } else if !sqlx::query_scalar::<_, bool>("select case when exists(select from instance_owner) then register_user($1,$2) else false end")
        .bind(id)
        .bind(input.invite)
        .fetch_one(&mut *tx)
        .await
        .map_err(internal)?
    {
        return Err(Status::FORBIDDEN);
    }
    let saved=sqlx::query("insert into accounts(actor,username,password_hash,email,display_name) values($1,$2,$3,$4,$5) on conflict do nothing").bind(id).bind(name).bind(encoded).bind(contact).bind(input.username).execute(&mut *tx).await.map_err(internal)?;
    if saved.rows_affected() != 1 {
        return Err(Status::CONFLICT);
    }
    app.issue(tx, &h, id, input.remember, Status::CREATED).await
}
#[derive(Deserialize)]
pub struct Login {
    username: String,
    password: String,
    #[serde(default)]
    remember: bool,
}
pub async fn login(
    State(app): State<App>,
    h: HeaderMap,
    Json(input): Json<Login>,
) -> Result<Response> {
    let row:Option<(Uuid,String,bool)>=sqlx::query_as("select actor,password_hash,coalesce(retry_after>now(),false) from accounts where username=$1").bind(input.username.to_ascii_lowercase()).fetch_optional(&app.db).await.map_err(internal)?;
    let Some((id, encoded, locked)) = row else {
        verify(input.password, app.dummy.clone()).await?;
        return Err(Status::UNAUTHORIZED);
    };
    if locked {
        return Err(Status::TOO_MANY_REQUESTS);
    }
    if !verify(input.password, encoded.clone()).await? {
        sqlx::query("update accounts set failures=failures+1,retry_after=case when failures>=4 then now()+interval '1 minute' end where actor=$1 and password_hash=$2").bind(id).bind(encoded).execute(&app.db).await.map_err(internal)?;
        return Err(Status::UNAUTHORIZED);
    }
    let mut tx = app.db.begin().await.map_err(internal)?;
    if sqlx::query(
        "update accounts set failures=0,retry_after=null where actor=$1 and password_hash=$2",
    )
    .bind(id)
    .bind(encoded)
    .execute(&mut *tx)
    .await
    .map_err(internal)?
    .rows_affected()
        != 1
    {
        return Err(Status::UNAUTHORIZED);
    }
    app.issue(tx, &h, id, input.remember, Status::OK).await
}
pub async fn dummy() -> String {
    hash(Uuid::new_v4().to_string())
        .await
        .expect("initialize Argon2id")
}
fn clear(app: &App, h: &HeaderMap) -> Response {
    (
        Status::NO_CONTENT,
        [(header::SET_COOKIE, app.cookie(h, "", Some(0)))],
    )
        .into_response()
}
#[derive(Deserialize)]
pub struct Logout {
    #[serde(default)]
    all: bool,
}
pub async fn logout(
    State(app): State<App>,
    h: HeaderMap,
    Json(input): Json<Logout>,
) -> Result<Response> {
    let id = app.actor(&h).await?;
    sqlx::query("delete from sessions where actor=$1 and ($2 or digest=sha256($3))")
        .bind(id)
        .bind(input.all)
        .bind(session(&h)?.as_bytes())
        .execute(&app.db)
        .await
        .map_err(internal)?;
    Ok(clear(&app, &h))
}
pub async fn sessions(State(app): State<App>, h: HeaderMap) -> Result<Json<Vec<Value>>> {
    let id = app.actor(&h).await?;
    Ok(Json(sqlx::query_scalar("select json_build_object('id',id,'device',device,'created',created,'expires',expires,'current',digest=sha256($1)) from sessions where actor=$2 and expires>now() order by created desc").bind(session(&h)?.as_bytes()).bind(id).fetch_all(&app.db).await.map_err(internal)?))
}
pub async fn revoke(State(app): State<App>, h: HeaderMap, Path(id): Path<Uuid>) -> Result<Status> {
    if sqlx::query("delete from sessions where actor=$1 and id=$2")
        .bind(app.actor(&h).await?)
        .bind(id)
        .execute(&app.db)
        .await
        .map_err(internal)?
        .rows_affected()
        == 0
    {
        return Err(Status::NOT_FOUND);
    }
    Ok(Status::NO_CONTENT)
}
#[derive(Deserialize)]
pub struct Profile {
    username: Option<String>,
    display_name: String,
    avatar: String,
    email: Option<String>,
}
pub async fn profile(
    State(app): State<App>,
    h: HeaderMap,
    Json(p): Json<Profile>,
) -> Result<Status> {
    let name = p.display_name.trim();
    if name.is_empty() || name.chars().count() > 80 || p.avatar.chars().count() > 8 {
        return Err(Status::BAD_REQUEST);
    }
    let username = p.username.as_deref().map(username).transpose()?;
    let saved=sqlx::query("update accounts set display_name=$1,email=$2,avatar=$3,username=coalesce($5,username) where actor=$4")
        .bind(name).bind(email(p.email)?).bind(p.avatar).bind(app.actor(&h).await?).bind(username)
        .execute(&app.db).await;
    if let Err(e) = saved {
        if e.as_database_error()
            .is_some_and(|d| d.is_unique_violation())
        {
            return Err(Status::CONFLICT);
        }
        return Err(internal(e));
    }
    Ok(Status::NO_CONTENT)
}
pub async fn me(State(app): State<App>, h: HeaderMap) -> Result<Json<Value>> {
    Ok(Json(sqlx::query_scalar("select json_build_object('id',actor,'username',username,'email',email,'display_name',display_name,'avatar',avatar,'admin',exists(select from instance_owner where actor=$1)) from accounts where actor=$1").bind(app.actor(&h).await?).fetch_one(&app.db).await.map_err(internal)?))
}
#[derive(Deserialize)]
pub struct ChangePassword {
    current: String,
    password: String,
}
pub async fn password(
    State(app): State<App>,
    h: HeaderMap,
    Json(input): Json<ChangePassword>,
) -> Result<Response> {
    let id = app.actor(&h).await?;
    let previous: String = sqlx::query_scalar("select password_hash from accounts where actor=$1")
        .bind(id)
        .fetch_one(&app.db)
        .await
        .map_err(internal)?;
    if !verify(input.current, previous.clone()).await? {
        return Err(Status::UNAUTHORIZED);
    }
    let encoded = hash(input.password).await?;
    let mut tx = app.db.begin().await.map_err(internal)?;
    if sqlx::query("update accounts set password_hash=$1,failures=0,retry_after=null where actor=$2 and password_hash=$3 and exists(select from sessions where digest=sha256($4) and actor=$2 and expires>now())").bind(encoded).bind(id).bind(previous).bind(session(&h)?.as_bytes()).execute(&mut *tx).await.map_err(internal)?.rows_affected()!=1{return Err(Status::UNAUTHORIZED)}
    sqlx::query("delete from sessions where actor=$1")
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(internal)?;
    tx.commit().await.map_err(internal)?;
    Ok(clear(&app, &h))
}
