/**
 * All writes use transactions, which MongoDB only supports on a replica set (or mongos).
 * Fail at startup with a clear message instead of returning 500 on every write.
 */
export async function assertReplicaSet(connection) {
  const info = await connection.db.admin().command({ hello: 1 });
  if (info.setName || info.msg === 'isdbgrid') return;
  throw new Error(
    'MongoDB is not running as a replica set, so transactions (all create/update actions) will fail. '
    + 'See SETUP.md.',
  );
}
