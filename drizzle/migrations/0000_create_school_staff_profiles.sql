CREATE TYPE public.app_role AS ENUM ('admin', 'procurement_officer', 'director', 'teacher');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  classroom text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, classroom) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in staff can read the school directory"
  ON public.profiles FOR SELECT TO authenticated
  USING (true);
CREATE POLICY "Staff can update their own profile details"
  ON public.profiles FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
CREATE POLICY "Staff can read only their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.handle_new_school_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  normalized_username text;
  profile_name text;
  profile_classroom text;
BEGIN
  normalized_username := lower(regexp_replace(
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    '[^a-z0-9._-]',
    '',
    'g'
  ));
  IF normalized_username = '' THEN
    normalized_username := 'staff-' || left(new.id::text, 8);
  END IF;

  profile_name := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), normalized_username);
  profile_classroom := nullif(btrim(new.raw_user_meta_data ->> 'classroom'), '');

  INSERT INTO public.profiles (user_id, username, full_name, classroom)
  VALUES (new.id, normalized_username, profile_name, profile_classroom)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, 'teacher'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_school_user() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_school_user() TO service_role;
CREATE TRIGGER on_auth_user_created_school_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_school_user();