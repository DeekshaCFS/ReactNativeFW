// The admin app tour, run automatically after login (AdminStack) and on demand
// from Settings.

import {DeviceEventEmitter} from 'react-native';
import type {TourStep} from './TourContext';

/** Set once the automatic tour has been completed; cleared on logout (Java KEY_APP_TOUR_COMPL). */
export const APP_TOUR_COMPLETED_KEY = 'app_tour_completed';

// Java HomeActivityNew.AppGuideForOwner_Skippable + OwnerDashboardFragment.OwnerAppTour_Skippable:
// + button, its first sheet row, Task tab, CRM tab, Employee tab, header menu, help icon, then
// the profile-completion card.
export const ADMIN_APP_TOUR_STEPS: TourStep[] = [
  // Java OwnerAppTour: spotlight on +, tapping it opens the options sheet and spotlights its first row.
  {
    key: 'fab',
    titleKey: 'add_tech_create_task',
    descriptionKey: 'add_tech_create_task_desc',
    radius: 62,
    onExit: () => DeviceEventEmitter.emit('openFabSheet'),
  },
  {
    key: 'fabFirstRow',
    anyTapAdvances: true,
    titleKey: 'title_add_tech',
    descriptionKey: 'title_add_tech',
    radius: 62,
    delayMs: 450,
    onExit: () => DeviceEventEmitter.emit('closeFabSheet'),
  },
  {key: 'taskTab', titleKey: 'app_tour_manage_task_title_owner', descriptionKey: 'app_tour_manage_task_desc_owner'},
  {key: 'crmTab', titleKey: 'manage_crm', descriptionKey: 'crm_desc'},
  {key: 'employeeTab', titleKey: 'manage_amc', descriptionKey: 'manage_amc_desc'},
  {key: 'headerMenu', titleKey: 'manage_expense_assigned_items', descriptionKey: 'manage_expense_assigned_items_desc'},
  {key: 'headerHelp', titleKey: 'help_and_support_tour', descriptionKey: 'help_and_support_tour', radius: 30},
  {key: 'profileCompletion', titleKey: 'profile', descriptionKey: 'complete_ur_profile', textPosition: 'below'},
];
