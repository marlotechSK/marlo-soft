# Marlo-Soft

Softvér pre pestovateľské pálenice (PWA + PHP API).

- `app/` – aplikácia (Vite + React), `app/public/api` – PHP API (SQLite).
- Vývoj: `cd app && npm ci && npm run dev`
- Nasadenie: každý push do `main` sa cez GitHub Actions zostaví a nahrá na https://palenica.marlotech.eu/.
  Nahráva sa cez HTTPS na `api/nasadenie.php` s tokenom v secrete `DEPLOY_TOKEN`. Na serveri sa nič nemaže a `api/config.php` sa nikdy neprepisuje.
