import { fresh, view, mutate, join, actor } from "./book.js";
import { check, quote } from "./money.js";
export function displayName(user) {
  if (!user) return "";
  const name = [user.first_name, user.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  const handle = user.username ? "@" + user.username : "";
  return (
    [name, handle].filter(Boolean).join(" · ") || "Telegram " + user.id
  ).slice(0, 80);
}
export async function service(store, uid, a, user) {
  if (user) check(uid === user.id);
  const profile = displayName(user);
  check(
    Number.isSafeInteger(uid) &&
      uid > 0 &&
      a &&
      JSON.stringify(a).length <= (a.type === "restore" ? 4000000 : 50000),
  );
  if (a.type === "quick") return quote(a.data);
  const personal = store.personal(uid),
    key = "user/" + uid;
  let idx = await store.read(key),
    teams = idx.value || [personal];
  let id = a.team || teams[0];
  if (a.type === "restore") {
    const copy = store.restore(uid, a.body);
    check(copy.owner === uid && copy.format === 1, "Invalid backup");
    id = (await store.random()).slice(0, 24);
    copy.id = id;
    copy.rev = 0;
    copy.title = copy.title.slice(0, 65) + " · Restored";
    await store.write("team/" + id, 0, copy);
    return service(store, uid, { type: "get", team: id }, user);
  }
  if (a.type === "createTeam") {
    id = (await store.random()).slice(0, 24);
  }
  if (a.type === "join") id = String(a.code).split("_")[0];
  check(/^[0-9a-f]{24}$/.test(id));
  let path = "team/" + id,
    record = await store.read(path),
    t = record.value;
  if (!t && (id === personal || a.type === "createTeam")) {
    t = fresh(id, uid, id === personal ? "Personal" : a.title);
    if (profile) t.members[0].profile = profile;
    await store.write(path, 0, t);
    record.version = 1;
  }
  if (!t && a.type === "get" && !a.team && id !== personal)
    return service(store, uid, { type: "get", team: personal }, user);
  check(t, "Team not found");
  if (id === personal && t.title === "دفتر شخصی") t.title = "Personal";
  async function remember() {
    let list = [id, ...teams.filter((k) => k !== id)];
    if (JSON.stringify(list) !== JSON.stringify(teams))
      await store.write(key, idx.version, list);
    teams = list;
  }
  if (a.type === "join") {
    join(t, uid, String(a.code).split("_")[1], profile || "Telegram " + uid);
    await store.write(path, record.version, t);
    await remember();
    return { pending: true };
  }
  if (a.type === "get" || a.type === "createTeam") {
    const current = t.members.find((m) => m.uid === uid);
    if (current && profile && current.profile !== profile) {
      current.profile = profile;
      await store.write(path, record.version, t);
    }
    let list = [];
    for (let k of teams) {
      let team = k === id ? t : (await store.read("team/" + k)).value;
      if (team?.members.some((m) => m.uid === uid))
        list.push({
          id: k,
          title:
            k === personal && team.title === "دفتر شخصی"
              ? "Personal"
              : team.title,
        });
    }
    if (!t.members.some((m) => m.uid === uid)) {
      if (a.team) throw new Error("Membership pending");
      return service(
        store,
        uid,
        {
          type: "get",
          team: list[0]?.id || personal,
        },
        user,
      );
    }
    if (!list.some((k) => k.id === id)) list.push({ id, title: t.title });
    await remember();
    if (!list.some((row) => row.id === personal))
      list.push({ id: personal, title: "Personal" });
    return { ...view(t, uid), teams: list };
  }
  actor(t, uid);
  if (a.type === "backup") {
    check(t.owner === uid);
    const copy = {
      ...t,
      format: 1,
      requests: [],
      invites: [],
      ops: [],
      members: t.members.map((m) =>
        m.uid === uid ? m : { id: m.id, label: m.label, rights: [] },
      ),
    };
    return { body: await store.backup(uid, copy) };
  }
  if (a.type === "draft" || a.type === "readDraft") {
    const draftKey = "draft/" + id + "/" + uid;
    const d = await store.read(draftKey);
    if (a.type === "readDraft") return d.value || {};
    check(a.rev === t.rev);
    await store.write(draftKey, d.version, {
      data: a.data,
      at: Date.now(),
      rev: t.rev,
    });
    return { saved: true };
  }
  let token = ["invite", "groupInvite"].includes(a.type)
    ? (await store.random()).slice(0, 32)
    : "";
  let result = mutate(t, uid, a, Date.now(), token);
  if (a.type.startsWith("preview")) return result;
  if (!result.duplicate) await store.write(path, record.version, t);
  return {
    state: view(t, uid),
    invite: token && !result.duplicate ? id + "_" + token : null,
  };
}
