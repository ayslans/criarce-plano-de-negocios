ALTER TABLE "oauth_accounts"
	DROP COLUMN "access_token_encrypted",
	DROP COLUMN "refresh_token_encrypted",
	DROP COLUMN "token_expires_at",
	DROP COLUMN "scope";
