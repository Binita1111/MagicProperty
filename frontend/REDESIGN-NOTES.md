# MagicProperty frontend refresh

This frontend update keeps the existing React/Vite application and Django API contract.

## What changed
- Light ivory, white, sage and forest-green visual theme.
- Home page explains the platform and links to Explore and Grow Your Assets.
- Home page featured properties are loaded from the existing Django properties API. It does not use stock property images. If no backend property photo is available, it shows a designed placeholder instead.
- Explore/feed page includes clear Buy and Sell actions. Logged-out visitors are sent to login or seller registration; seller accounts can open the existing property creation flow.
- Seller registration is preselected when someone chooses Sell while logged out.
- Existing API functions, property models and backend routes are not changed.

## Install
From the project root:

```powershell
cd frontend
npm install
npm run dev
```

The frontend expects the existing Django backend to be running and configured through the existing Vite API proxy / `VITE_API_URL` setting. Real property listings and photos will appear on Home when published property records with uploaded images exist in Django.
