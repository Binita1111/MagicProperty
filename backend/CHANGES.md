# Change log

## Automatic listing publication

- New property listings are created with `approved` status and are visible immediately.
- Seller edits keep active properties published; inactive properties remain inactive.
- Existing pending properties are changed to approved by migration `0003_auto_publish_properties`. Rejected properties remain rejected.
- New professional profiles and service listings are publicly available immediately.
- `ServiceProvider.is_verified` remains a separate verification/trust indicator and is not granted automatically.
- Admin approval/rejection and professional verification endpoints remain available for exceptional moderation and trust checks.
- Seller status changes no longer allow placing a property back into a pending approval queue.
