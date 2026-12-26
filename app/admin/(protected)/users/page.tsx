import { AdminUsersWorkspace } from "@/components/admin-users-workspace";

type UsersPageProps = {
  searchParams: Promise<{ user?: string }>;
};

export default async function UsersPage({ searchParams }: UsersPageProps) {
  const { user } = await searchParams;

  return (
    <AdminUsersWorkspace
      pageTitle="Users"
      formTitleNew="Register Player"
      formTitleEdit="Edit Player"
      introCopy="Manage registered end users, player profiles, poll responses, and point history."
      newButtonLabel="New Player"
      createButtonLabel="Create Player"
      directoryTitle="All Registered Players"
      emptyMessage="No players yet: people who register on the site will be listed here."
      initialSelectedUserId={user?.trim() ?? ""}
    />
  );
}
