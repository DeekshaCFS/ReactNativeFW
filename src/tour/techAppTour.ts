// The technician app tour, run automatically after login (technician Home) and
// on demand from Settings.

/**
 * Set once the automatic tour has been completed. Manual logout keeps it (Java
 * logoutTechnician), so it is separate from the admin key.
 */
export const TECH_APP_TOUR_COMPLETED_KEY = 'tech_app_tour_completed';

// Java OnDemandTechAppTour + HomeActivityNew.OnDemandAppGuideForTech: profile
// completion card, then the Task tab, then the header menu button (which
// holds Issued Items/Expenditure in its drawer).
export const TECH_APP_TOUR_STEPS = [
  {key: 'profileCompletion', titleKey: 'tourProfileTitle', descriptionKey: 'tourProfileDesc'},
  {key: 'taskTab', titleKey: 'tourTaskTitle', descriptionKey: 'tourTaskDesc'},
  {key: 'headerMenu', titleKey: 'tourMenuTitle', descriptionKey: 'tourMenuDesc'},
];
