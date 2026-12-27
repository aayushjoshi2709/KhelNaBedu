package api

import "database/sql"

// Migrate creates the schema. The advisory lock stops instances that start
// together from racing each other.
func Migrate(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`SELECT pg_advisory_xact_lock(726354)`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS users (
		id BIGSERIAL PRIMARY KEY,
		username TEXT NOT NULL,
		pass TEXT NOT NULL,
		wins INTEGER NOT NULL DEFAULT 0,
		played INTEGER NOT NULL DEFAULT 0,
		ad_free BOOLEAN NOT NULL DEFAULT FALSE,
		created TIMESTAMPTZ NOT NULL DEFAULT now())`); err != nil {
		return err
	}
	// Accounts made before email verification existed count as verified.
	if _, err := tx.Exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT,
		ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT TRUE`); err != nil {
		return err
	}
	if _, err := tx.Exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS streak INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS last_play DATE,
		ADD COLUMN IF NOT EXISTS last_gain INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS last_bonus INTEGER NOT NULL DEFAULT 0`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS identities (
		provider TEXT NOT NULL,
		sub TEXT NOT NULL,
		user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		created TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (provider, sub))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower ON users (lower(email)) WHERE email IS NOT NULL`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS users_wins ON users (wins DESC) WHERE played > 0`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS friends (
		a BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		b BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		accepted BOOLEAN NOT NULL DEFAULT FALSE,
		created TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (a, b))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS friends_b ON friends (b)`); err != nil {
		return err
	}
	// fav_a: a marked b as a favourite; fav_b: b marked a.
	if _, err := tx.Exec(`ALTER TABLE friends ADD COLUMN IF NOT EXISTS fav_a BOOLEAN NOT NULL DEFAULT FALSE,
		ADD COLUMN IF NOT EXISTS fav_b BOOLEAN NOT NULL DEFAULT FALSE`); err != nil {
		return err
	}
	// Friend streak: days in a row the two played a game together.
	if _, err := tx.Exec(`ALTER TABLE friends ADD COLUMN IF NOT EXISTS streak INT NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS last_play DATE`); err != nil {
		return err
	}
	// daily: what a player did on one day, for the daily missions.
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS daily (
		uid BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		day DATE NOT NULL,
		games INT NOT NULL DEFAULT 0, people INT NOT NULL DEFAULT 0,
		friend INT NOT NULL DEFAULT 0, wins INT NOT NULL DEFAULT 0,
		PRIMARY KEY (uid, day))`); err != nil {
		return err
	}
	// devices: push tokens of the phones a player is logged in on.
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS devices (
		token TEXT PRIMARY KEY,
		uid BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		platform TEXT NOT NULL DEFAULT '',
		updated TIMESTAMPTZ NOT NULL DEFAULT now())`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS devices_uid ON devices (uid)`); err != nil {
		return err
	}
	// Coins and the looks bought with them: see shop.go.
	if _, err := tx.Exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS coins INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS frame TEXT NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS freezes INTEGER NOT NULL DEFAULT 0`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS owned (
		uid BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		item TEXT NOT NULL,
		bought TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (uid, item))`); err != nil {
		return err
	}
	// recent: who a player last finished a game with, newest first on Home.
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS recent (
		a BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		b BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		at TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (a, b))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS blocks (
		a BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		b BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		created TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (a, b))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS blocks_b ON blocks (b)`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS reports (
		id BIGSERIAL PRIMARY KEY,
		by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		about BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		reason TEXT NOT NULL,
		created TIMESTAMPTZ NOT NULL DEFAULT now())`); err != nil {
		return err
	}
	return tx.Commit()
}
