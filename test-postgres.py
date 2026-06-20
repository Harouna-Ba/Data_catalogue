#!/usr/bin/env python3
"""
Script de test PostgreSQL pour Data Insight Hub
Vérifie que la base de données est correctement configurée
"""
import subprocess
import sys
import os

def run_command(cmd, password=None):
    """Exécute une commande shell"""
    try:
        env = os.environ.copy()
        if password:
            env['PGPASSWORD'] = password
        
        result = subprocess.run(
            cmd,
            shell=True,
            capture_output=True,
            text=True,
            env=env
        )
        return result.returncode == 0, result.stdout, result.stderr
    except Exception as e:
        return False, "", str(e)

def test_postgres():
    """Teste la connexion PostgreSQL"""
    print("🔍 Vérification PostgreSQL...")
    
    success, output, error = run_command("psql --version")
    if success:
        print(f"✓ PostgreSQL installé: {output.strip()}")
    else:
        print("✗ PostgreSQL non trouvé")
        return False
    
    print("\n🔍 Vérification du service...")
    success, output, error = run_command("pg_isready -h localhost")
    if success:
        print("✓ Service PostgreSQL actif")
    else:
        print("✗ Service PostgreSQL inactif")
        print("   Essayez: sudo systemctl start postgresql")
        return False
    
    print("\n🔍 Vérification de la base de données...")
    success, output, error = run_command(
        "psql -U babou -h localhost -d data_insight_hub -c 'SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = \\'public\\';'",
        password="pass"
    )
    
    if success:
        print("✓ Base de données accessible")
        if "9" in output:  # 9 tables
            print("✓ Toutes les tables créées (9 tables trouvées)")
        else:
            print(f"⚠️  Nombre de tables: {output}")
    else:
        print("✗ Impossible d'accéder à la base de données")
        print(f"  Erreur: {error}")
        return False
    
    print("\n🔍 Vérification des tables...")
    success, output, error = run_command(
        "psql -U babou -h localhost -d data_insight_hub -c '\\\\dt'",
        password="pass"
    )
    
    if success:
        required_tables = [
            'users', 'profiles', 'user_roles', 'analyses',
            'snapshots', 'column_overrides', 'projects',
            'project_datasets', 'sessions'
        ]
        
        missing = [t for t in required_tables if t not in output]
        
        if missing:
            print(f"✗ Tables manquantes: {', '.join(missing)}")
            return False
        else:
            print("✓ Toutes les tables requises trouvées")
    
    print("\n🔍 Vérification des utilisateurs...")
    success, output, error = run_command(
        "psql -U babou -h localhost -d data_insight_hub -c 'SELECT COUNT(*) as count FROM users;'",
        password="pass"
    )
    
    if success:
        print("✓ Table users accessible")
    else:
        print("✗ Impossible de lire la table users")
        return False
    
    return True

def main():
    """Fonction principale"""
    print("=" * 50)
    print("Data Insight Hub - PostgreSQL Test")
    print("=" * 50)
    print()
    
    if test_postgres():
        print("\n" + "=" * 50)
        print("✓ PostgreSQL est correctement configuré!")
        print("=" * 50)
        print("\nProchaines étapes:")
        print("  1. npm install (dans le répertoire du projet)")
        print("  2. cd server && npm install")
        print("  3. Démarrer le backend: node server/api.js")
        print("  4. Démarrer le frontend: npm run dev")
        return 0
    else:
        print("\n" + "=" * 50)
        print("✗ Configuration PostgreSQL incomplète")
        print("=" * 50)
        print("\nConsultez: POSTGRESQL_MIGRATION.md")
        return 1

if __name__ == "__main__":
    sys.exit(main())