// src/utils/userRole.ts
//
// Role helpers shared by login, navigation and the check-in gate.
// Group ids mirror Java Constant.UserGroupId; login stores UserGroupCode under the
// AsyncStorage key `group_id` (see completeLogin.ts) next to the `role` name.
export const USER_GROUP_ID = {
  OWNER: 1,
  FIELDWORKER: 2,
  ZONEHEAD: 3,
  MANAGER: 4,
  // Backend group ids; Java only uses 5 and 6 in the edit-employee form (EditEmpFragment).
  HR: 5,
  ACCOUNTANT: 6,
  SUBADMIN: 7,
} as const;

// "SubAdmin", "Sub Admin", "sub-admin" all normalise to "subadmin".
const normalise = (s?: string | null) => (s ?? '').toLowerCase().replace(/[^a-z]/g, '');

export const isSubAdmin = (role?: string | null, groupId?: number | string | null) =>
  Number(groupId) === USER_GROUP_ID.SUBADMIN || normalise(role) === 'subadmin';

export const isOwnerOrAdmin = (role?: string | null, groupId?: number | string | null) =>
  Number(groupId) === USER_GROUP_ID.OWNER || ['admin', 'owner'].includes(normalise(role));

export const isZoneHead = (role?: string | null, groupId?: number | string | null) =>
  Number(groupId) === USER_GROUP_ID.ZONEHEAD || normalise(role) === 'zonehead';

export const isManager = (role?: string | null, groupId?: number | string | null) =>
  Number(groupId) === USER_GROUP_ID.MANAGER || normalise(role) === 'manager';

export const isHR = (role?: string | null, groupId?: number | string | null) =>
  Number(groupId) === USER_GROUP_ID.HR || ['hr', 'hrassociate'].includes(normalise(role));

export const isAccountant = (role?: string | null, groupId?: number | string | null) =>
  Number(groupId) === USER_GROUP_ID.ACCOUNTANT || normalise(role) === 'accountant';

// Office staff who work in the admin screens but are not the owner.
export const isStaffAdmin = (role?: string | null, groupId?: number | string | null) =>
  isSubAdmin(role, groupId) || isManager(role, groupId) || isZoneHead(role, groupId);

// Roles that use the admin navigation shell (AdminStack / AdminTabs).
export const usesAdminShell = (role?: string | null, groupId?: number | string | null) =>
  isOwnerOrAdmin(role, groupId) || isStaffAdmin(role, groupId);

// Java HomeActivityNew only runs the attendance check / check-out for non-owner roles;
// sub-admin, manager and zone head are among them, owner/admin is not.
export const needsCheckIn = (role?: string | null, groupId?: number | string | null) =>
  isStaffAdmin(role, groupId);

// What differs between the roles that share the admin screens.
export const getRolePermissions = (role?: string | null, groupId?: number | string | null) => {
  const staff = isStaffAdmin(role, groupId);
  const managerTier = isManager(role, groupId) || isZoneHead(role, groupId);
  return {
    // Java LeadManagementFragment / LeadDetailsFragment: form link, update status, delete.
    manageLeads: !managerTier,
    // Java EmployeeListFragment: zone filter.
    filterByZone: !managerTier,
    // Java SettingsFragment cardView_bank (the "Accounts" row).
    accountsSettings: !staff,
    // Java HomeActivityNew: the tour starts by itself for everyone here except a zone head.
    autoAppTour: !isZoneHead(role, groupId),
    // Java HomeActivityNew: the skipped app tour ends in the add-first-employee sheet. Owner,
    // sub-admin and manager get both (zone head gets no tour).
    addFirstFieldworker: !staff || isManager(role, groupId) || isSubAdmin(role, groupId),
    // Java OwnerDashboardFragment: the attendance card opens the user's own attendance.
    ownAttendanceFromDashboard: managerTier,
    // Java EmployeeLeaveList: everyone applies for and sees their own leaves, except
    // owner and sub-admin, who get a read-only list of all employees' leaves.
    personalLeaves: !(isOwnerOrAdmin(role, groupId) || isSubAdmin(role, groupId)),
    // Java PersonalLeaveTabHost: the second tab is "Personal Leaves" for these two.
    personalLeavesLabel: managerTier,
    // Java ProfileFragmentNew (owner) vs SubAdminProfileFragmnt / ManagerProfileFragmnt:
    // only the owner sees the company details, service type and triggers.
    companyProfile: !staff,
    employeeCountField: !isSubAdmin(role, groupId),
    aadhaarField: isSubAdmin(role, groupId),
    // Java SubAdminProfileFragmnt: its own look, and the Triggers section.
    subAdminProfile: isSubAdmin(role, groupId),
    // Java ManagerProfileFragmnt (manager and zone head): the sub-admin look, but no Triggers
    // section and no Cancel button.
    managerProfile: managerTier,
    staffProfileLook: isSubAdmin(role, groupId) || managerTier,
  };
};

// The signed-in role, set by RootNavigator before it renders the app, so screens can
// read their permissions without waiting on storage.
let currentPermissions = getRolePermissions();

export const setCurrentRole = (role?: string | null, groupId?: number | string | null) => {
  currentPermissions = getRolePermissions(role, groupId);
};

export const getCurrentPermissions = () => currentPermissions;