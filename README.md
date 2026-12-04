# MagicProperty — Complete Project

MagicProperty is a real-estate platform for Nepal. It brings together **Properties**, **Services**, and **Professionals**, while retaining the original platform vision around knowledge, people, property, and asset growth.

This standalone source package includes the React/Vite frontend, Django REST backend, and the interest-registration and roadmap features.

## 1. Requirements

Install these before setup:

- **Python 3.11 or 3.12** (use the same version for the virtual environment and Django dependencies)
- **Node.js 20 LTS or newer** and npm
- **Git**
- A code editor such as VS Code

SQLite is configured for local development by default. PostgreSQL can be configured later for deployment.

## 2. Extract and open the project

1. Create a new folder, for example `C:\MagicProperty-New`.
2. Extract this ZIP. The extracted structure should be:

```text
magic-property/
  backend/
  frontend/
  README.md
  .gitignore
```

3. Open the `magic-property` folder in VS Code.

## 3. Configure and run the Django backend

Open **PowerShell terminal 1** in VS Code:

```powershell
cd C:\MagicProperty-New\magic-property\backend

py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1

python -m pip install --upgrade pip
pip install -r requirements\base.txt

Copy-Item .env.example .env
```

If PowerShell blocks virtual-environment activation, run this once in the same terminal, then activate again:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

Open `backend\.env` and set a private random `SECRET_KEY`. For local development, these values are suitable:

```env
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
FRONTEND_URL=http://localhost:5173
```

Keep `DB_NAME` empty to use SQLite. Do not commit `.env` to GitHub and do not share its secret key.

Then, still inside `backend` with the virtual environment active:

```powershell
python manage.py check
python manage.py migrate
python manage.py seed_categories
python manage.py seed_project_stages
python manage.py createsuperuser
python manage.py runserver
```

The backend runs at `http://127.0.0.1:8000/`.

Optional demo data: the backend README documents `python manage.py seed_demo`. Use it only if you want the provided demo users/properties; do not run it on a database containing data you want to preserve.

### Django admin

Open `http://127.0.0.1:8000/admin/` and sign in with the superuser you created. Interest submissions are managed under **Interest Registrations**.

## 4. Configure and run the React frontend

Keep the backend terminal running. Open **PowerShell terminal 2**:

```powershell
cd C:\MagicProperty-New\magic-property\frontend

Copy-Item .env.example .env
npm install
npm run dev
```

The frontend runs at `http://localhost:5173/`. In development, Vite forwards `/api` and `/media` requests to Django at `http://127.0.0.1:8000`.

## 5. Test the new prototype features

Visit:

- Homepage: `http://localhost:5173/`
- Register your interest: `http://localhost:5173/register-interest`
- Roadmap: `http://localhost:5173/roadmap`
- API documentation: `http://127.0.0.1:8000/api/docs/`
- Django admin: `http://127.0.0.1:8000/admin/`

Submit a test interest registration, then sign in to Django Admin and open **Interest Registrations** to confirm it was saved. The public form creates a new registration; administrative listing and status updates are restricted to administrators.

Run backend checks/tests from the backend terminal:

```powershell
python manage.py check
python manage.py test apps.interest
```

Run a frontend production build from the frontend terminal:

```powershell
npm run build
```

## 6. Push this as a new GitHub repository

Create a new **empty** repository on GitHub. Do not initialize it with a README, `.gitignore`, or license because this project already contains those files.

Then open PowerShell in the extracted `magic-property` root folder (the folder containing both `backend` and `frontend`):

```powershell
cd C:\MagicProperty-New\magic-property

git init
git add .
git status
git commit -m "Initial MagicProperty project"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-USERNAME/YOUR-NEW-REPOSITORY.git
git push -u origin main
```

Replace the remote URL with your actual new GitHub repository URL. Check `git status` before committing. The `.gitignore` files exclude local environments, databases, uploaded media, build output, and `.env` secrets.

## 7. Important project folders

```text
magic-property/
├── backend/
│   ├── apps/
│   │   ├── accounts/
│   │   ├── properties/
│   │   ├── services/
│   │   ├── inquiries/
│   │   ├── notifications/
│   │   ├── reviews/
│   │   ├── recommendations/
│   │   ├── chatbot/
│   │   ├── documents/
│   │   ├── estimation/
│   │   ├── projects/
│   │   ├── payments/
│   │   └── interest/       # Interest registration feature
│   ├── config/
│   ├── requirements/
│   ├── manage.py
│   └── .env.example
├── frontend/
│   ├── public/
│   ├── scripts/
│   ├── src/
│   │   ├── components/
│   │   ├── lib/
│   │   └── pages/
│   ├── package.json
│   └── .env.example
├── .gitignore
└── README.md
```

## 8. Feature notes and current limitations

- The platform retains the three main marketplace categories: Properties, Services, and Professionals.
- The interest-registration feature stores submissions in Django and provides admin management.
- The roadmap communicates planned development stages; a roadmap item is not automatically a completed/available feature.
- AI integration is optional and uses the configured fallback when no provider is configured.
- Payments are sandbox-only; a live payment gateway is not included.
- Configure real email, database, domain, CORS, and production security settings before deployment.
- This is a development source package. Run the checks and tests above before using it for a live service.

## 9. Security and backup reminders

Never upload `.env`, `.venv`, `db.sqlite3`, uploaded property images, private documents, or credentials to a public GitHub repository. Back up the database and uploaded media separately. For production, set `DEBUG=False`, generate a new strong `SECRET_KEY`, configure HTTPS and trusted origins, and use PostgreSQL with restricted credentials.
