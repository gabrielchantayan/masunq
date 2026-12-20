use super::{App, internal};
use axum::{
    Json,
    extract::{Query, State},
    http::{HeaderMap, StatusCode as Status},
};
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

#[derive(Deserialize)]
pub struct Filter {
    agent: Option<Uuid>,
    session: Option<Uuid>,
    artifact: Option<Uuid>,
}

pub async fn recent(
    State(app): State<App>,
    h: HeaderMap,
    Query(q): Query<Filter>,
) -> Result<Json<Value>, Status> {
    let owner = app.actor(&h).await?;
    // Choose the revision inside the filter: a later edit by another agent must not replace it.
    let items = sqlx::query_scalar::<_, Value>(
        "with recent as (
   select distinct on (artifact_id) * from activity
   where owner_id=$1 and ($2::uuid is null or agent_id=$2)
     and ($3::uuid is null or session_id=$3) and ($4::uuid is null or artifact_id=$4)
   order by artifact_id, seq desc
 ), page as (select * from recent order by seq desc limit 50)
 select json_build_object('id',v.id,'title',v.title,'revision',v.revision,'agent_id',a.agent_id,
   'agent_name',a.agent_name,'session',a.session_id,'session_name',coalesce(s.name,s.external_id))
 from page a join versions v on (v.owner_id,v.id,v.revision)=(a.owner_id,a.artifact_id,a.revision)
 left join live_sessions s on s.id=a.session_id and s.owner_id=$1 order by a.seq desc",
    )
    .bind(owner)
    .bind(q.agent)
    .bind(q.session)
    .bind(q.artifact)
    .fetch_all(&app.db)
    .await
    .map_err(internal)?;
    let agents=sqlx::query_scalar::<_,Value>("select json_build_object('id',id,'name',name) from (
 select id,name from agents where actor=$1 union select agent_id,agent_name from activity where owner_id=$1 and agent_id is not null) keys order by name,id")
 .bind(owner).fetch_all(&app.db).await.map_err(internal)?;
    let sessions=sqlx::query_scalar::<_,Value>("select json_build_object('id',id,'name',coalesce(name,external_id),'agent_id',agent_id) from live_sessions where owner_id=$1 order by coalesce(name,external_id),id")
 .bind(owner).fetch_all(&app.db).await.map_err(internal)?;
    Ok(Json(
        json!({"items":items,"agents":agents,"sessions":sessions}),
    ))
}
