import os


class Settings:
    """Everything comes from the environment; see .env.example."""

    def __init__(self, env=os.environ):
        self.supabase_url = env.get("SUPABASE_URL", "").rstrip("/")
        self.supabase_key = env.get("SUPABASE_KEY", "")  # the publishable key: public by design
        # Where people reach this server and the page. Render fills RENDER_EXTERNAL_URL itself.
        self.api_url = (env.get("API_URL") or env.get("RENDER_EXTERNAL_URL") or "http://localhost:8000").rstrip("/")
        self.site_urls = [u.strip().rstrip("/") for u in env.get("SITE_URLS", "").split(",") if u.strip()]
        missing = [k for k, v in (("SUPABASE_URL", self.supabase_url), ("SUPABASE_KEY", self.supabase_key)) if not v]
        if missing:
            raise RuntimeError(f"missing environment: {', '.join(missing)}")
