# Invite Name Fields Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add optional first_name and last_name fields to the invite flow so inviters can include the invitee's name, which pre-fills the signup form.

**Architecture:** New nullable columns on `invites` table, updated RPC functions to accept/return them, updated forms on web (user + admin) and mobile, and updated invite landing page + auth page to pass names through to signup.

**Tech Stack:** Supabase (Postgres RPC), Next.js server actions, React (ShadCN UI), React Native (NativeWind), Trigger.dev (email task)

---

### Task 1: Database Migration — Add columns and update RPCs

**Files:**
- Create: `supabase/migrations/<timestamp>_add_invite_name_fields.sql`

**Step 1: Write the migration**

```sql
-- Add optional name fields to invites table
alter table public.invites add column first_name text;
alter table public.invites add column last_name text;

-- Update create_invite to accept name params
create or replace function public.create_invite(
  p_email text,
  p_role text default 'user',
  p_first_name text default null,
  p_last_name text default null
)
returns json
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  caller_id uuid := auth.uid();
  caller_role text;
  caller_status text;
  invites_enabled boolean;
  expiry_days int;
  limit_count int;
  limit_period_days int;
  recent_count int;
  new_token text;
  new_invite_id uuid;
begin
  -- Get caller info
  select role, status into caller_role, caller_status
  from public.profiles where id = caller_id;

  if caller_status = 'suspended' then
    return json_build_object('error', 'Your account is suspended');
  end if;

  -- Non-admins can only invite as 'user'
  if caller_role != 'admin' and p_role != 'user' then
    return json_build_object('error', 'Only admins can assign roles');
  end if;

  -- Check if invites are enabled (admins bypass)
  if caller_role != 'admin' then
    select coalesce((select value::boolean from public.app_settings where key = 'invites_enabled'), true)
    into invites_enabled;

    if not invites_enabled then
      return json_build_object('error', 'Invites are currently disabled');
    end if;
  end if;

  -- Check if email is already a member
  if exists (select 1 from auth.users where email = lower(p_email)) then
    return json_build_object('error', 'This email is already registered');
  end if;

  -- Check for duplicate pending invite from same sender
  if exists (
    select 1 from public.invites
    where invited_by = caller_id
      and email = lower(p_email)
      and status = 'pending'
      and expires_at > now()
  ) then
    return json_build_object('error', 'You already have a pending invite for this email');
  end if;

  -- Rate limit check (admins bypass)
  if caller_role != 'admin' then
    select coalesce((select value::int from public.app_settings where key = 'invite_limit_count'), 10)
    into limit_count;

    select coalesce((select value::int from public.app_settings where key = 'invite_limit_period_days'), 30)
    into limit_period_days;

    select count(*) into recent_count
    from public.invites
    where invited_by = caller_id
      and created_at > now() - (limit_period_days || ' days')::interval;

    if recent_count >= limit_count then
      return json_build_object('error', 'You have reached your invite limit. Try again later.');
    end if;
  end if;

  -- Get expiry days setting
  select coalesce((select value::int from public.app_settings where key = 'invite_expiry_days'), 7)
  into expiry_days;

  -- Generate token
  new_token := encode(gen_random_bytes(32), 'hex');

  -- Create invite (now with optional name fields)
  insert into public.invites (token, invited_by, email, role, first_name, last_name, expires_at)
  values (new_token, caller_id, lower(p_email), p_role, nullif(trim(p_first_name), ''), nullif(trim(p_last_name), ''), now() + (expiry_days || ' days')::interval)
  returning id into new_invite_id;

  -- Log activity
  perform public.log_activity(
    caller_id,
    caller_id,
    'invite',
    'sent',
    'Invite sent to ' || p_email,
    'invite',
    json_build_object('invite_id', new_invite_id, 'email', p_email, 'role', p_role)::jsonb
  );

  return json_build_object(
    'id', new_invite_id,
    'token', new_token,
    'email', lower(p_email),
    'expires_at', (now() + (expiry_days || ' days')::interval)::text
  );
end;
$$;

-- Update validate_invite_token to return invitee name fields
create or replace function public.validate_invite_token(p_token text)
returns json
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  invite_row record;
  inviter_name text;
begin
  select * into invite_row
  from public.invites
  where token = p_token
    and status = 'pending'
    and expires_at > now();

  if invite_row is null then
    return json_build_object('valid', false);
  end if;

  select coalesce(first_name || ' ' || last_name, first_name, 'Someone')
  into inviter_name
  from public.profiles
  where id = invite_row.invited_by;

  return json_build_object(
    'valid', true,
    'email', invite_row.email,
    'inviter_name', inviter_name,
    'role', invite_row.role,
    'first_name', invite_row.first_name,
    'last_name', invite_row.last_name
  );
end;
$$;

-- Update admin_get_invites to return invitee name fields
create or replace function public.admin_get_invites(
  search_query text default null,
  status_filter text default null,
  page_number int default 1,
  page_size int default 20
)
returns table (
  id uuid,
  token text,
  invited_by uuid,
  inviter_first_name text,
  inviter_last_name text,
  email text,
  role text,
  status text,
  accepted_by uuid,
  accepted_by_first_name text,
  accepted_by_last_name text,
  first_name text,
  last_name text,
  expires_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
security definer
set search_path = 'public'
as $$
begin
  return query
  with filtered as (
    select i.*,
      p.first_name as p_first_name,
      p.last_name as p_last_name,
      ap.first_name as ap_first_name,
      ap.last_name as ap_last_name
    from public.invites i
    join public.profiles p on p.id = i.invited_by
    left join public.profiles ap on ap.id = i.accepted_by
    where (search_query is null or i.email ilike '%' || search_query || '%')
      and (status_filter is null or i.status = status_filter)
  )
  select
    f.id, f.token, f.invited_by,
    f.p_first_name, f.p_last_name,
    f.email, f.role, f.status,
    f.accepted_by, f.ap_first_name, f.ap_last_name,
    f.first_name, f.last_name,
    f.expires_at, f.accepted_at, f.created_at,
    count(*) over() as total_count
  from filtered f
  order by f.created_at desc
  limit page_size
  offset (page_number - 1) * page_size;
end;
$$;
```

**Step 2: Apply migration**

Run: `npx supabase db push --local` or apply via MCP tool.

**Step 3: Commit**

```
feat(db): add first_name and last_name to invites table and RPCs
```

---

### Task 2: Update Shared Types

**Files:**
- Modify: `packages/shared/src/types/index.ts:31-45` (Invite interface)

**Step 1: Add name fields to Invite interface**

Add `first_name` and `last_name` after the `email` field:

```typescript
export interface Invite {
  id: string;
  token: string;
  invited_by: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  role: string;
  status: InviteStatus;
  accepted_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  // Joined fields (from queries)
  inviter_name?: string;
  accepted_by_name?: string;
}
```

**Step 2: Commit**

```
feat(shared): add first_name and last_name to Invite type
```

---

### Task 3: Update Server Action — `sendInvite()`

**Files:**
- Modify: `apps/web/src/features/invites/actions.ts:8-69`

**Step 1: Extract and pass name fields**

Update the `sendInvite` function to extract `first_name` and `last_name` from FormData and pass them to the RPC. Also pass `recipientFirstName` to the email task for personalization.

```typescript
export async function sendInvite(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const email = formData.get("email") as string;
  const role = (formData.get("role") as string) || "user";
  const firstName = (formData.get("first_name") as string) || undefined;
  const lastName = (formData.get("last_name") as string) || undefined;

  if (!email || !email.includes("@")) {
    return { error: "Please enter a valid email address" };
  }

  const { data, error } = await supabase.rpc("create_invite", {
    p_email: email.toLowerCase(),
    p_role: role,
    p_first_name: firstName || null,
    p_last_name: lastName || null,
  });

  // ... rest unchanged, except add recipientFirstName to email trigger:
  try {
    await tasks.trigger("send-invite-email", {
      inviterName,
      recipientEmail: result.email!,
      recipientFirstName: firstName || undefined,
      token: result.token!,
      expiresAt: result.expires_at!,
    });
  }
  // ...
}
```

**Step 2: Commit**

```
feat(web): pass first_name/last_name through sendInvite action
```

---

### Task 4: Update Web Invite Form

**Files:**
- Modify: `apps/web/src/features/invites/components/invite-form.tsx:70-106`

**Step 1: Add name input fields**

Add optional first name and last name inputs in a row above the email field. Keep the same horizontal layout pattern on `sm:` breakpoints.

The form should change from a single-row `flex-row` layout to a stacked layout with a name row on top:

```tsx
<form action={formAction} className="space-y-3">
  <div className="grid grid-cols-2 gap-3">
    <div>
      <Label htmlFor="invite-first-name" className="sr-only">
        First name
      </Label>
      <Input
        id="invite-first-name"
        name="first_name"
        placeholder="First name (optional)"
      />
    </div>
    <div>
      <Label htmlFor="invite-last-name" className="sr-only">
        Last name
      </Label>
      <Input
        id="invite-last-name"
        name="last_name"
        placeholder="Last name (optional)"
      />
    </div>
  </div>
  <div className="flex flex-col sm:flex-row gap-3">
    <div className="flex-1">
      <Label htmlFor="invite-email" className="sr-only">
        Email
      </Label>
      <Input
        id="invite-email"
        name="email"
        type="email"
        placeholder="colleague@example.com"
        required
      />
    </div>
    {isAdmin && (
      <Select name="role" defaultValue="user">
        ...
      </Select>
    )}
    <Button type="submit" disabled={pending || stats?.remaining === 0}>
      {pending ? "Sending..." : "Send invite"}
    </Button>
  </div>
</form>
```

**Step 2: Commit**

```
feat(web): add optional name fields to invite form
```

---

### Task 5: Update Admin Invite Table

**Files:**
- Modify: `apps/web/src/features/invites/components/admin-invite-table.tsx:27-42` (AdminInvite interface)
- Modify: `apps/web/src/features/invites/components/admin-invite-table.tsx:288-355` (table columns)

**Step 1: Add name fields to AdminInvite interface**

```typescript
interface AdminInvite {
  // ... existing fields ...
  first_name: string | null;
  last_name: string | null;
  // ... rest ...
}
```

**Step 2: Add "Invitee" column to table**

Add a column after Email that shows the invitee's name when provided. Use the existing `formatName` helper but handle the case where both are null (show em dash).

```tsx
<TableHead className="hidden md:table-cell">Invitee</TableHead>
```

```tsx
<TableCell className="hidden md:table-cell text-muted-foreground">
  {invite.first_name || invite.last_name
    ? formatName(invite.first_name, invite.last_name)
    : "\u2014"}
</TableCell>
```

**Step 3: Update queries.ts if needed**

Check `apps/web/src/features/invites/queries.ts` — if `getAdminInvites` maps fields, update it to include `first_name` and `last_name`.

**Step 4: Commit**

```
feat(web): show invitee name in admin invite table
```

---

### Task 6: Update Invite Landing Page + Auth Page for Pre-fill

**Files:**
- Modify: `apps/web/src/app/(auth)/invite/[token]/page.tsx:35-39,70-72` — pass names in redirect URL
- Modify: `apps/web/src/app/(auth)/auth/page.tsx:6-13` — read name params
- Modify: `apps/web/src/features/auth/components/auth-panel.tsx:28-34,65-73,287-296,358-359,432-433` — accept and forward name props to SignUpForm, pre-fill inputs

**Step 1: Update invite landing page to pass names**

```typescript
const result = data as {
  valid: boolean;
  email?: string;
  inviter_name?: string;
  first_name?: string;
  last_name?: string;
} | null;

// In the redirect link:
const signupParams = new URLSearchParams({
  mode: "signup",
  invite: token,
  email: result.email ?? "",
});
if (result.first_name) signupParams.set("first_name", result.first_name);
if (result.last_name) signupParams.set("last_name", result.last_name);

<Link href={`/auth?${signupParams.toString()}`}>
```

**Step 2: Update auth page to read name params**

```typescript
searchParams: Promise<{
  message?: string;
  mode?: string;
  invite?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
}>;

// Pass to AuthPanel:
<AuthPanel
  message={message}
  mode={mode}
  inviteToken={invite}
  inviteEmail={email}
  inviteFirstName={first_name}
  inviteLastName={last_name}
/>
```

**Step 3: Update AuthPanel and SignUpForm**

Add `inviteFirstName` and `inviteLastName` props to `AuthPanel` and `SignUpForm`. Use as `defaultValue` on the name inputs:

```tsx
function SignUpForm({
  inviteToken,
  inviteEmail,
  inviteFirstName,
  inviteLastName,
}: {
  inviteToken?: string;
  inviteEmail?: string;
  inviteFirstName?: string;
  inviteLastName?: string;
}) {
  // ...
  <Input
    id="first_name"
    name="first_name"
    placeholder="John"
    defaultValue={inviteFirstName}
    required
  />
  <Input
    id="last_name"
    name="last_name"
    placeholder="Doe"
    defaultValue={inviteLastName}
    required
  />
```

**Step 4: Commit**

```
feat(web): pre-fill signup name fields from invite data
```

---

### Task 7: Update Mobile Invite Screen

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/invites.tsx:46-112` — add name inputs and pass to RPC

**Step 1: Add name state and inputs**

Add `firstName` and `lastName` state. Add two Input components above the email input. Pass to RPC:

```typescript
const [firstName, setFirstName] = useState("");
const [lastName, setLastName] = useState("");

// In handleSend:
const { data, error } = await supabase.rpc("create_invite", {
  p_email: email.trim().toLowerCase(),
  p_first_name: firstName.trim() || null,
  p_last_name: lastName.trim() || null,
});

// Reset on success:
setFirstName("");
setLastName("");
setEmail("");
```

Add inputs in the form section:

```tsx
<View className="flex-row gap-3">
  <View className="flex-1">
    <Input
      label="First name"
      placeholder="First name (optional)"
      value={firstName}
      onChangeText={setFirstName}
      textContentType="givenName"
    />
  </View>
  <View className="flex-1">
    <Input
      label="Last name"
      placeholder="Last name (optional)"
      value={lastName}
      onChangeText={setLastName}
      textContentType="familyName"
    />
  </View>
</View>
```

**Step 2: Update mobile sign-up to read name params**

Modify: `apps/mobile/app/(auth)/sign-up.tsx:19-28` — read `first_name` and `last_name` from search params and initialize state:

```typescript
const { invite, email: inviteEmail, first_name: inviteFirstName, last_name: inviteLastName } = useLocalSearchParams<{
  invite?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
}>();

const [firstName, setFirstName] = useState(inviteFirstName ?? "");
const [lastName, setLastName] = useState(inviteLastName ?? "");
```

**Step 3: Commit**

```
feat(mobile): add optional name fields to invite form and pre-fill signup
```

---

### Task 8: Personalize Invite Email

**Files:**
- Modify: `trigger/send-invite-email.ts:6-9` — add `recipientFirstName` to payload type
- Modify: `apps/web/src/emails/invite.tsx:5-9,20-26` — accept and use recipient name

**Step 1: Update Trigger.dev task payload**

```typescript
type InviteEmailPayload = {
  inviterName: string;
  recipientEmail: string;
  recipientFirstName?: string;
  token: string;
  expiresAt: string;
};
```

Pass `recipientFirstName` to the email template:

```typescript
react: InviteEmail({
  inviterName: payload.inviterName,
  inviteUrl,
  expiresAt: payload.expiresAt,
  recipientFirstName: payload.recipientFirstName,
}),
```

**Step 2: Update email template**

```tsx
type InviteEmailProps = {
  inviterName: string;
  inviteUrl: string;
  expiresAt: string;
  recipientFirstName?: string;
};

export function InviteEmail({ inviterName, inviteUrl, expiresAt, recipientFirstName }: InviteEmailProps) {
  // ... existing code, add greeting:
  return (
    <EmailLayout preview={`${inviterName} invited you to join ${APP_NAME}`}>
      <Heading as="h1" style={heading}>
        You&apos;re invited!
      </Heading>
      <Text style={paragraph}>
        {recipientFirstName ? `Hi ${recipientFirstName}, ` : ""}
        <strong>{inviterName}</strong> has invited you to join{" "}
        <strong>{APP_NAME}</strong>.
      </Text>
      {/* ... rest unchanged */}
    </EmailLayout>
  );
}
```

**Step 3: Commit**

```
feat(email): personalize invite email with recipient name
```

---

### Task 9: Verify and Test

**Step 1: Build web app**

Run: `npm run build:web`
Expected: Clean build, no type errors.

**Step 2: Manual test checklist**

- [ ] User invite form shows optional first/last name fields
- [ ] Admin invite form shows optional first/last name fields
- [ ] Admin invite table shows "Invitee" column with names when present
- [ ] Invite landing page passes names through to signup URL
- [ ] Signup form pre-fills names from invite link
- [ ] Mobile invite form has name fields
- [ ] Sending invite without names still works (backward compatible)
- [ ] Invite email shows personalized greeting when name provided

**Step 3: Commit**

```
feat: add optional name fields to invite system
```
