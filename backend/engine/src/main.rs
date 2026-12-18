//! Read one RLS-filtered workspace on stdin. Never open a network connection.
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    io, process,
};

fn assemble(mut data: Value) -> Result<Value, &'static str> {
    let workspace = data["workspace"]["id"]
        .as_str()
        .ok_or("missing workspace")?
        .to_owned();
    let user = data["userId"].as_str().ok_or("missing user")?.to_owned();
    for rows in data
        .as_object()
        .ok_or("expected object")?
        .values()
        .filter_map(Value::as_array)
    {
        if rows.iter().any(|r| r["workspace_id"] != workspace) {
            return Err("workspace mismatch");
        }
    }
    let members = data["members"].as_array_mut().ok_or("missing members")?;
    if !members.iter().any(|m| m["user_id"] == user) {
        return Err("not a member");
    }
    for member in members {
        let row = member.as_object_mut().ok_or("invalid member")?;
        let profile = row.remove("profile").unwrap_or(Value::Null);
        let name = row
            .remove("display_name")
            .filter(Value::is_string)
            .unwrap_or_else(|| profile["full_name"].clone());
        row.insert("full_name".into(), json!(name.as_str().unwrap_or("Member")));
        row.insert(
            "email".into(),
            json!(profile["email"].as_str().unwrap_or("")),
        );
    }

    // Keep the same task population as the board, including completed QA tickets.
    let mut reports = HashMap::new();
    for p in data["projects"].as_array().ok_or("missing projects")? {
        reports.insert(
            p["id"].as_str().ok_or("invalid project")?,
            json!({"statuses": {}, "resolved": 0, "minutes": 0}),
        );
    }
    for t in data["tasks"].as_array().ok_or("missing tasks")? {
        let Some(report) = t["project_id"].as_str().and_then(|id| reports.get_mut(id)) else {
            continue;
        };
        let status = t["status"].as_str().ok_or("missing task status")?;
        let count = &mut report["statuses"][status];
        *count = json!(count.as_u64().unwrap_or(0) + 1);
        if t["type"] == "bug" && status == "done" {
            report["resolved"] = json!(report["resolved"].as_u64().unwrap() + 1);
        }
    }
    let minutes: HashSet<_> = data["pages"]
        .as_array()
        .ok_or("missing pages")?
        .iter()
        .filter(|p| p["kind"] == "mom")
        .filter_map(|p| p["meeting_id"].as_str())
        .collect();
    for m in data["meetings"].as_array().ok_or("missing meetings")? {
        if m["status"] == "cancelled" || !minutes.contains(m["id"].as_str().unwrap_or_default()) {
            continue;
        }
        if let Some(report) = m["project_id"].as_str().and_then(|id| reports.get_mut(id)) {
            report["minutes"] = json!(report["minutes"].as_u64().unwrap() + 1);
        }
    }
    let summary = json!(reports);
    data["reports"] = summary;
    Ok(data)
}

fn main() {
    let Ok(input) = serde_json::from_reader(io::stdin().lock()) else {
        process::exit(2)
    };
    match assemble(input) {
        Ok(data) => {
            if serde_json::to_writer(io::stdout().lock(), &data).is_err() {
                process::exit(3)
            }
        }
        Err(reason) => {
            eprintln!("{reason}");
            process::exit(1)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample() -> Value {
        json!({"workspace":{"id":"w"},"userId":"u","members":[{"user_id":"u","workspace_id":"w","display_name":"Sam","profile":{"full_name":"S","email":"e"}}],
          "projects":[{"id":"p","workspace_id":"w"}],
          "tasks":[{"project_id":"p","workspace_id":"w","status":"done","type":"bug"},{"project_id":"p","workspace_id":"w","status":"done","type":"task"}],
          "meetings":[{"id":"m","workspace_id":"w","project_id":"p"},{"id":"n","workspace_id":"w","project_id":"p","status":"cancelled"}],
          "pages":[{"meeting_id":"m","workspace_id":"w","kind":"mom"},{"meeting_id":"m","workspace_id":"w","kind":"mom"},{"meeting_id":"n","workspace_id":"w","kind":"mom"}]})
    }
    #[test]
    fn reports_and_profiles() {
        let v = assemble(sample()).unwrap();
        assert_eq!(
            v["reports"]["p"],
            json!({"resolved":1,"minutes":1,"statuses":{"done":2}})
        );
        assert_eq!(v["members"][0]["full_name"], "Sam");
        assert_eq!(v["members"][0]["email"], "e");
    }
    #[test]
    fn rejects_foreign_rows_and_nonmembers() {
        let mut v = sample();
        v["tasks"][0]["workspace_id"] = json!("other");
        assert!(assemble(v).is_err());
        let mut v = sample();
        v["userId"] = json!("other");
        assert!(assemble(v).is_err());
    }
}
