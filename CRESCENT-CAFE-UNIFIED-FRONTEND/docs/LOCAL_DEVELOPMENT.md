# Local development — Windows

## 1. Start the backend first

From the backend project folder:

```powershell
Copy-Item .env.example .env
# Edit .env and set ADMIN_BOOTSTRAP_EMAIL, ADMIN_BOOTSTRAP_PASSWORD and a strong JWT_SECRET.
docker compose up --build -d db api
```

The API container runs Alembic migrations through `scripts/start.sh`. Create the first administrator:

```powershell
docker compose exec api python -m scripts.bootstrap_admin
```

Optional local sample catalog:

```powershell
docker compose exec api python -m scripts.seed_sample_menu
```

Check `http://localhost:8000/health`, `http://localhost:8000/ready` and `http://localhost:8000/docs`.

## 2. Start the website

Open a second PowerShell window:

```powershell
cd path\to\CRESCENT-CAFE-UNIFIED
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

## 3. Configure CORS and payment callback

In the backend `.env`:

```dotenv
CORS_ORIGINS=http://localhost:3000
QR_SITE_URL=http://localhost:3000
CASHFREE_RETURN_URL=http://localhost:3000/payments/cashfree-return
```

Restart the backend after changing environment variables:

```powershell
docker compose restart api
```

## 4. Local test accounts

- Customer: use the Customer sign in page to register a customer account, unless public customer registration has been disabled by the deployment.
- Admin: use the one-time protected bootstrap operation. Public admin registration is intentionally absent.
- Rider: an Admin creates the rider account in the Admin → Riders screen; the rider changes the temporary password at first sign-in.

## 5. Shut down

```powershell
docker compose down
```

To remove the local PostgreSQL data volume as well, use `docker compose down -v` only when you intentionally want to erase local cafe data.
