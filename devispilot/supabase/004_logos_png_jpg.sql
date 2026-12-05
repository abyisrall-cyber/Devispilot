-- DevisPilot – Étape 6 : le PDF accepte uniquement les logos PNG et JPG.
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.
update storage.buckets
set allowed_mime_types = array['image/png','image/jpeg']
where id = 'logos';
