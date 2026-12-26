import { AdminUsersWorkspace } from "@/components/admin-users-workspace";

export default function TeamPage() {
  return (
    <AdminUsersWorkspace
      apiPath="/api/admin/team"
      directoryKind="team"
      pageTitle="Team"
      formTitleNew="Register Team Member"
      formTitleEdit="Edit Team Member"
      introCopy="Create accounts for your team, assign roles, and keep notes on who should manage the back end."
      newButtonLabel="New Team Member"
      createButtonLabel="Create Team Member"
      directoryTitle="All Team Members"
      emptyMessage="No team members yet: the people you invite or register will be listed here."
    />
  );
}
