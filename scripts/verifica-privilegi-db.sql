-- Report diagnostico: non modifica ruoli, schemi, oggetti o grant.
-- Eseguire con psql sul database applicativo concordato, insieme ai DBA.
\set ON_ERROR_STOP on
BEGIN TRANSACTION READ ONLY;

\echo '=== Connessione corrente (verificare ambiente e database prima di interpretare) ==='
SELECT current_database() AS database, session_user, current_user,
       current_setting('search_path') AS search_path_sessione;

\echo '=== Schemi attesi e proprietari ==='
WITH expected(schema_name, migration_role) AS (
  VALUES ('catalog', 'ctla'), ('release', 'rlsa'), ('integrations', 'itga')
)
SELECT e.schema_name, e.migration_role AS owner_atteso,
       n.nspname IS NOT NULL AS schema_presente,
       pg_get_userbyid(n.nspowner) AS owner_effettivo
FROM expected e LEFT JOIN pg_namespace n ON n.nspname = e.schema_name
ORDER BY e.schema_name;

\echo '=== Ruoli attesi e attributi sensibili ==='
WITH expected(role_name) AS (
  VALUES ('ctla'), ('ctlu'), ('rlsa'), ('rlsu'), ('itga'), ('itgu')
)
SELECT e.role_name, r.oid IS NOT NULL AS ruolo_presente,
       r.rolcanlogin, r.rolsuper, r.rolcreaterole, r.rolcreatedb, r.rolinherit
FROM expected e LEFT JOIN pg_roles r ON r.rolname = e.role_name
ORDER BY e.role_name;

\echo '=== Membership dirette (anche non ereditate automaticamente) ==='
SELECT member.rolname AS membro, parent.rolname AS ruolo_assegnato,
       m.admin_option
FROM pg_auth_members m
JOIN pg_roles member ON member.oid = m.member
JOIN pg_roles parent ON parent.oid = m.roleid
WHERE member.rolname IN ('ctla', 'ctlu', 'rlsa', 'rlsu', 'itga', 'itgu')
ORDER BY 1, 2;

\echo '=== Configurazioni search_path per ruolo e database ==='
SELECT COALESCE(r.rolname, '<tutti i ruoli>') AS ruolo,
       COALESCE(d.datname, '<tutti i database>') AS database,
       config.impostazione
FROM pg_db_role_setting s
LEFT JOIN pg_roles r ON r.oid = s.setrole
LEFT JOIN pg_database d ON d.oid = s.setdatabase
CROSS JOIN LATERAL unnest(s.setconfig) AS config(impostazione)
WHERE (s.setrole = 0 OR r.rolname IN ('ctla', 'ctlu', 'rlsa', 'rlsu', 'itga', 'itgu'))
  AND (s.setdatabase = 0 OR d.datname = current_database())
  AND config.impostazione LIKE 'search_path=%'
ORDER BY 1, 2, 3;

\echo '=== Privilegi effettivi sugli schemi attesi ==='
WITH expected(role_name, own_schema, kind) AS (
  VALUES ('ctla', 'catalog', 'migrazione'), ('ctlu', 'catalog', 'applicativa'),
         ('rlsa', 'release', 'migrazione'), ('rlsu', 'release', 'applicativa'),
         ('itga', 'integrations', 'migrazione'), ('itgu', 'integrations', 'applicativa')
), schemas(schema_name) AS (VALUES ('catalog'), ('release'), ('integrations'))
SELECT e.role_name, e.kind, e.own_schema, s.schema_name,
       r.oid IS NOT NULL AS ruolo_presente, n.oid IS NOT NULL AS schema_presente,
       CASE WHEN r.oid IS NOT NULL AND n.oid IS NOT NULL
            THEN has_schema_privilege(r.oid, n.oid, 'USAGE') END AS usage,
       CASE WHEN r.oid IS NOT NULL AND n.oid IS NOT NULL
            THEN has_schema_privilege(r.oid, n.oid, 'CREATE') END AS create
FROM expected e CROSS JOIN schemas s
LEFT JOIN pg_roles r ON r.rolname = e.role_name
LEFT JOIN pg_namespace n ON n.nspname = s.schema_name
ORDER BY e.role_name, s.schema_name;

\echo '=== Oggetti esistenti: owner e privilegi effettivi delle utenze applicative ==='
WITH apps(role_name, own_schema) AS (
  VALUES ('ctlu', 'catalog'), ('rlsu', 'release'), ('itgu', 'integrations')
), objects AS (
  SELECT c.oid, n.nspname AS schema_name, c.relname, c.relkind, c.relowner
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN ('catalog', 'release', 'integrations')
    AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
)
SELECT a.role_name, a.own_schema, o.schema_name, o.relname, o.relkind,
       pg_get_userbyid(o.relowner) AS owner,
       CASE WHEN o.relkind = 'S' THEN has_sequence_privilege(r.oid, o.oid, 'USAGE') END AS seq_usage,
       CASE WHEN o.relkind = 'S' THEN has_sequence_privilege(r.oid, o.oid, 'SELECT') END AS seq_select,
       CASE WHEN o.relkind = 'S' THEN has_sequence_privilege(r.oid, o.oid, 'UPDATE') END AS seq_update,
       CASE WHEN o.relkind <> 'S' THEN has_table_privilege(r.oid, o.oid, 'SELECT') END AS tab_select,
       CASE WHEN o.relkind <> 'S' THEN has_table_privilege(r.oid, o.oid, 'INSERT') END AS tab_insert,
       CASE WHEN o.relkind <> 'S' THEN has_table_privilege(r.oid, o.oid, 'UPDATE') END AS tab_update,
       CASE WHEN o.relkind <> 'S' THEN has_table_privilege(r.oid, o.oid, 'DELETE') END AS tab_delete,
       CASE WHEN o.relkind <> 'S' THEN has_table_privilege(r.oid, o.oid, 'TRUNCATE') END AS tab_truncate,
       CASE WHEN o.relkind <> 'S' THEN has_table_privilege(r.oid, o.oid, 'REFERENCES') END AS tab_references,
       CASE WHEN o.relkind <> 'S' THEN has_table_privilege(r.oid, o.oid, 'TRIGGER') END AS tab_trigger
FROM apps a JOIN pg_roles r ON r.rolname = a.role_name CROSS JOIN objects o
ORDER BY a.role_name, o.schema_name, o.relname;

\echo '=== Fine report; nessuna modifica applicata ==='
ROLLBACK;
