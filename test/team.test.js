import test from "node:test";
import assert from "node:assert/strict";
import { service } from "../tgcloud/lib/service.js";
function session() {
  const map = new Map();
  let seq = 0;
  const store = {
    personal: (uid) => String(uid).padStart(24, "0"),
    random: async () => String(++seq).padStart(32, "0"),
    read: async (k) => structuredClone(map.get(k) || { version: 0 }),
    write: async (k, version, value) => {
      assert.equal(map.get(k)?.version || 0, version);
      map.set(k, structuredClone({ value, version: version + 1 }));
    },
  };
  const call = (uid, a, first = "P" + uid) =>
    service(store, uid, a, {
      id: uid,
      first_name: first,
      username: "user" + uid,
    });
  return {
    call,
    async write(uid, t, a) {
      return call(uid, { team: t.id, op: "op" + ++seq, rev: t.rev, ...a });
    },
  };
}
test("team approval, verified identities, legacy balances and shared invitations", async () => {
  const { call, write } = session();
  let t = await call(1, { type: "get" });
  assert.equal(t.members[0].label, "P1 · @user1");
  t = (await write(1, t, { type: "member", label: "Alias" })).state;
  t = (
    await write(1, t, {
      type: "save",
      data: {
        title: "Old",
        gross: "22.30",
        currency: "USD",
        people: ["m1", "m2", "m3"].slice(0, 2),
      },
    })
  ).state;
  const order = t.orders[0].id;
  t = (await write(1, t, { type: "done", id: order })).state;
  t = (await write(1, t, { type: "collect", ids: [order] })).state;
  const { invite } = await write(1, t, { type: "groupInvite" });
  for (const uid of [2, 3])
    await call(uid, { type: "join", code: invite, label: "Fake identity" });
  await assert.rejects(call(2, { type: "get", team: t.id }));
  t = await call(1, { type: "get" });
  assert.equal(t.requests.length, 2);
  t = (
    await write(1, t, {
      type: "approve",
      request: t.requests[0].id,
      accept: true,
      linkTo: "m2",
    })
  ).state;
  t = (
    await write(1, t, {
      type: "approve",
      request: t.requests[0].id,
      accept: true,
    })
  ).state;
  assert.equal(t.members.length, 3);
  assert.equal(t.members[1].label, "P2 · @user2");
  const m = await call(2, { type: "get", team: t.id }, "Updated");
  assert.equal(m.members[1].label, "Updated · @user2");
  assert.equal(m.orders[0].left.m2, 1115);
  assert.equal((await call(3, { type: "get", team: t.id })).orders.length, 0);
  assert.ok((await write(2, m, { type: "groupInvite" })).invite);
});
test("only creator edits, only self logs, live split locks on delivery, only owner collects", async () => {
  const { call, write } = session();
  let t = await call(1, { type: "get" });
  const { invite } = await write(1, t, { type: "groupInvite" });
  await call(2, { type: "join", code: invite });
  t = await call(1, { type: "get" });
  t = (
    await write(1, t, {
      type: "approve",
      request: t.requests[0].id,
      accept: true,
    })
  ).state;
  const other = t.members[1].id;
  const data = {
    title: "Shared",
    target: "7M",
    gross: "31.22",
    currency: "USD",
    people: ["m1", other],
    split: "liveCash",
  };
  t = (await write(2, t, { type: "save", data })).state;
  const id = t.orders[0].id;
  await assert.rejects(write(1, t, { type: "save", id, data }));
  await assert.rejects(
    write(1, t, { type: "addCash", id, member: other, value: "7M" }),
  );
  t = (await write(1, t, { type: "addCash", id, value: "2M" })).state;
  await assert.rejects(write(2, t, { type: "done", id }));
  t = (await write(2, t, { type: "addCash", id, value: "5M" })).state;
  assert.equal(t.orders[0].shares[other], 2230);
  assert.equal(t.orders[0].logs.length, 2);
  t = (
    await write(2, t, {
      type: "save",
      id,
      data: { ...data, split: "liveTime" },
    })
  ).state;
  t = (await write(2, t, { type: "logTime", id, value: "30" })).state;
  t = (await write(1, t, { type: "logTime", id, value: "45" })).state;
  t = (await write(1, t, { type: "logTime", id, value: "30", replace: true }))
    .state;
  assert.equal(t.orders[0].shares.m1, 1561);
  t = (await write(2, t, { type: "done", id })).state;
  await assert.rejects(write(2, t, { type: "logTime", id, value: "30" }));
  await assert.rejects(write(2, t, { type: "collect", ids: [id] }));
  t = (await write(1, t, { type: "collect", ids: [id] })).state;
  assert.equal(t.orders[0].left[other], 1561);
});
