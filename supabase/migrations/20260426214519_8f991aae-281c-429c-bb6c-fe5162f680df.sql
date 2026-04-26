-- Ensure invite codes are always generated on insert if missing
DROP TRIGGER IF EXISTS trg_set_subject_invite_code ON public.shared_subjects;
CREATE TRIGGER trg_set_subject_invite_code
BEFORE INSERT ON public.shared_subjects
FOR EACH ROW
EXECUTE FUNCTION public.set_subject_invite_code();

-- Keep updated_at fresh on shared_subjects edits
DROP TRIGGER IF EXISTS trg_shared_subjects_updated_at ON public.shared_subjects;
CREATE TRIGGER trg_shared_subjects_updated_at
BEFORE UPDATE ON public.shared_subjects
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();