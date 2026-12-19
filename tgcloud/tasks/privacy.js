import { storage } from "../lib/store.js";
// Operator-only CLI task. Never wire it to a handler or endpoint.
export default async function ({ uid, confirm } = {}) {
  const store = await storage();
  const queue = await store.read("privacy/requests");
  const pending = Object.keys(queue.value || {});
  if (!uid) return { pending };
  uid = Number(uid);
  if (!pending.includes(String(uid))) throw Error("Missing request");
  const pendingOrder = await store.read("pending/" + uid);
  const key = "user/" + uid,
    idx = await store.read(key);
  const ids = [...new Set([...(idx.value || []), store.personal(uid)])];
  const record = [];
  for (const id of ids) {
    const row = await store.read("team/" + id);
    if (row.value)
      record.push({ id, owner: row.value.owner === uid, version: row.version });
  }
  if (confirm !== "ERASE-" + uid)
    return {
      record,
      warning:
        "Owned teams will be erased. Verify ownership and resolve outstanding claims first.",
    };
  for (const id of ids) {
    let path = "team/" + id,
      row = await store.read(path),
      t = row.value;
    if (t) {
      if (t.owner === uid) {
        for (const m of t.members.filter((m) => m.uid)) {
          const draft = "draft/" + id + "/" + m.uid,
            d = await store.read(draft);
          if (d.version) await store.remove(draft, d.version);
        }
        await store.remove(path, row.version);
      } else {
        let member = t.members.find((m) => m.uid === uid);
        if (member) {
          member.label = "Removed member";
          delete member.uid;
          delete member.profile;
          member.rights = [];
          t.invites = t.invites.filter((i) => i.member !== member.id);
        }
        t.requests = t.requests.filter((x) => x.uid !== uid);
        t.ops = t.ops.filter((o) => !o.startsWith(uid + "/"));
        t.rev++;
        await store.write(path, row.version, t);
      }
    }
    const draft = "draft/" + id + "/" + uid,
      d = await store.read(draft);
    if (d.version) await store.remove(draft, d.version);
  }
  if (pendingOrder.version)
    await store.remove("pending/" + uid, pendingOrder.version);
  if (idx.version) await store.remove(key, idx.version);
  delete queue.value[uid];
  await store.write("privacy/requests", queue.version, queue.value);
  return { removed: true };
}
