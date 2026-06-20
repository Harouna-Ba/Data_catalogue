#!/usr/bin/env python3
"""db_connector.py

Serveur HTTP minimal pour tester une connexion PostgreSQL/MySQL
avec des identifiants fournis par l'utilisateur.

Usage:
  python3 db_connector.py

Il propose en premier lieu de renseigner le moteur et les accès, puis démarre une API sur localhost:5000.
Endpoints:
  GET  /status   - vérifie la connexion et renvoie le moteur utilisé
  GET  /tables   - liste les tables du schéma courant
  POST /query    - exécute une requête SQL JSON
"""

import json
import os
import sys
import getpass
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

try:
    import psycopg2
    import psycopg2.extras
except ImportError:
    psycopg2 = None

try:
    import mysql.connector
except ImportError:
    mysql = None


def prompt_value(name, default=None, hidden=False):
    value = os.getenv(name)
    if value:
        return value.strip()

    prompt = f"{name} [{default}]" if default else f"{name}"
    prompt += ": "
    if hidden:
        value = getpass.getpass(prompt)
    else:
        value = input(prompt)
    value = value.strip()
    return value if value else default


def choose_engine():
    engine = os.getenv('DB_ENGINE')
    if engine:
        return engine.lower()

    while True:
        engine = input('Choisir le moteur de base de données (postgres/mysql) [postgres]: ').strip().lower()
        if engine == '':
            return 'postgres'
        if engine in ('postgres', 'mysql'):
            return engine
        print('Veuillez entrer postgres ou mysql.')


def build_connection(engine, host, port, user, password, database):
    if engine == 'postgres':
        if psycopg2 is None:
            raise ImportError('psycopg2 n\'est pas installé. Exécutez: pip install psycopg2-binary')

        conn = psycopg2.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            dbname=database,
        )
        conn.autocommit = True
        return conn

    if engine == 'mysql':
        if mysql is None:
            raise ImportError('mysql-connector-python n\'est pas installé. Exécutez: pip install mysql-connector-python')

        return mysql.connector.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database=database,
        )

    raise ValueError('Moteur inconnu: ' + engine)


def format_rows(rows):
    return [dict(row) for row in rows]


class DBRequestHandler(BaseHTTPRequestHandler):
    def _send_json(self, status, payload):
        payload_bytes = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(payload_bytes)))
        self.end_headers()
        self.wfile.write(payload_bytes)

    def _read_json(self):
        length = int(self.headers.get('Content-Length', 0))
        if length == 0:
            return {}
        data = self.rfile.read(length).decode('utf-8')
        return json.loads(data)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == '/status':
            conn = self.server.connection
            engine = self.server.engine
            self._send_json(200, {
                'engine': engine,
                'connected': conn is not None,
            })
            return

        if parsed.path == '/tables':
            try:
                conn = self.server.connection
                engine = self.server.engine
                cursor = conn.cursor(dictionary=True) if engine == 'mysql' else conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
                if engine == 'postgres':
                    cursor.execute("SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN ('information_schema', 'pg_catalog') ORDER BY table_schema, table_name")
                else:
                    cursor.execute("SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN ('information_schema', 'mysql', 'performance_schema', 'sys') ORDER BY table_schema, table_name")
                rows = cursor.fetchall()
                cursor.close()
                self._send_json(200, {'tables': format_rows(rows)})
            except Exception as exc:
                self._send_json(500, {'error': str(exc)})
            return

        self._send_json(404, {'error': 'Endpoint inconnu'})

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == '/query':
            payload = self._read_json()
            sql = payload.get('sql')
            params = payload.get('params', [])
            if not sql:
                self._send_json(400, {'error': 'Le champ sql est requis'})
                return

            try:
                conn = self.server.connection
                cursor = conn.cursor(dictionary=True) if self.server.engine == 'mysql' else conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
                cursor.execute(sql, params)
                rows = cursor.fetchall()
                cursor.close()
                self._send_json(200, {'rows': format_rows(rows)})
            except Exception as exc:
                self._send_json(500, {'error': str(exc)})
            return

        self._send_json(404, {'error': 'Endpoint inconnu'})

    def log_message(self, format, *args):
        sys.stderr.write('%s - - [%s] %s\n' % (self.address_string(), self.log_date_time_string(), format % args))


def main():
    print('=== Data Insight Hub DB Connector ===')
    engine = choose_engine()
    host = prompt_value('DB_HOST', 'localhost')
    default_port = '5432' if engine == 'postgres' else '3306'
    port = prompt_value('DB_PORT', default_port)
    user = prompt_value('DB_USER', 'root' if engine == 'mysql' else 'babou')
    password = prompt_value('DB_PASSWORD', hidden=True)
    database = prompt_value('DB_NAME', 'data_insight_hub')

    print(f"Connexion à {engine}://{user}@{host}:{port}/{database}...")
    try:
        connection = build_connection(engine, host, int(port), user, password, database)
        print('Connexion réussie.')
    except Exception as exc:
        print('Erreur de connexion:', exc)
        sys.exit(1)

    server_address = ('127.0.0.1', 5000)
    httpd = HTTPServer(server_address, DBRequestHandler)
    httpd.connection = connection
    httpd.engine = engine

    print('API db_connector disponible sur http://127.0.0.1:5000')
    print('Endpoints: GET /status, GET /tables, POST /query')
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nArrêt du serveur...')
    finally:
        connection.close()


if __name__ == '__main__':
    main()
