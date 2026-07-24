# EduPlan

Pierwszy techniczny szkielet aplikacji.

## Wymagania

- Node.js 20+
- Docker Desktop
- Git

## Uruchomienie

1. Skopiuj `.env.example` do `.env`.
2. Uruchom bazę:
   ```bash
   docker compose up -d
   ```
3. Zainstaluj zależności:
   ```bash
   npm install
   ```
4. Wygeneruj klienta Prisma:
   ```bash
   npm run db:generate
   ```
5. Utwórz pierwszą migrację:
   ```bash
   npm run db:migrate -- --name init
   ```
6. Uruchom aplikację:
   ```bash
   npm run dev
   ```
7. Otwórz `http://localhost:3000`.

Endpoint kontrolny: `http://localhost:3000/api/health`.
