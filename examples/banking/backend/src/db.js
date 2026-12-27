import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const one = async (sql, args) => (await pool.query(sql, args)).rows[0];

export const db = {
  findUser: (email, password) => one('select * from users where email = $1 and password = crypt($2, password)', [email, password]),
  insertTransfer: (t) => one('insert into transfers (user_id, from_acc, to_acc, amount, state) values ($1,$2,$3,$4,$5) returning *', Object.values(t)),
  setState: (id, state, ref) => one('update transfers set state = $2, ref = coalesce($3, ref) where id = $1 returning *', [id, state, ref]),
};
