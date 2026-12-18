import { db, kv } from "sdk";
import { sql } from "sdk/db";
import { keyFor, lock, unlock } from "./vault.js";
import { check } from "./money.js";
async function random() {
  return (await db.get(sql`SELECT lower(hex(randomblob(32))) AS value`)).value;
}
export async function storage() {
  const key = "od:v1:main";
  let secret = await kv.get(key, { consistent: true });
  if (!secret) {
    check(
      !(await db.get(sql`SELECT id FROM orders_dot_v1 LIMIT 1`)),
      "کلید بازیابی در دسترس نیست",
    );
    await kv.add(key, await random());
    secret = await kv.get(key, { consistent: true });
  }
  check(secret?.length === 64);
  return {
    random,
    async backup(uid, data) {
      return lock(secret, "backup/" + uid, (await random()).slice(0, 48), data);
    },
    restore(uid, data) {
      return unlock(secret, "backup/" + uid, data);
    },
    personal: (uid) => keyFor(secret, "personal/" + uid).slice(0, 24),
    async read(key) {
      let id = keyFor(secret, key),
        r = await db.get(
          sql`SELECT rev,body FROM orders_dot_v1 WHERE id=${id}`,
        );
      return r
        ? { version: r.rev, value: unlock(secret, id + "/" + r.rev, r.body) }
        : { version: 0 };
    },
    async remove(key, version) {
      const id = keyFor(secret, key);
      const r = await db.run(
        sql`DELETE FROM orders_dot_v1 WHERE id=${id} AND rev=${version}`,
      );
      check(r.rowsAffected === 1, "رکورد تغییر کرده است");
    },
    async write(key, version, value) {
      let id = keyFor(secret, key),
        rev = version + 1,
        body = lock(
          secret,
          id + "/" + rev,
          (await random()).slice(0, 48),
          value,
        );
      let r = version
        ? await db.run(
            sql`UPDATE orders_dot_v1 SET rev=${rev},body=${body} WHERE id=${id} AND rev=${version}`,
          )
        : await db.run(
            sql`INSERT OR IGNORE INTO orders_dot_v1 (id,rev,body) VALUES (${id},${rev},${body})`,
          );
      check(r.rowsAffected === 1, "هم‌زمان یک تغییر ثبت شد. حساب را تازه کن");
    },
  };
}
