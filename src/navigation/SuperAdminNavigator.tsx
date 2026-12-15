import { createNativeStackNavigator } from "@react-navigation/native-stack";
import AllVenuesListScreen from "../screens/superadmin/AllVenuesListScreen";
import CreateVenueScreen from "../screens/superadmin/CreateVenueScreen";
import AssignAdminScreen from "../screens/superadmin/AssignAdminScreen";
import AllGamesListScreen from "../screens/superadmin/AllGamesListScreen";
import AllGroupsListScreen, { AllTeamsListScreen, AllClubsListScreen, AllTrainingCampsListScreen } from "../screens/superadmin/AllGroupsListScreen";
import AllEventsListScreen from "../screens/superadmin/AllEventsListScreen";
import AdminModerationScreen from "../screens/superadmin/AdminModerationScreen";
import AllUsersListScreen from "../screens/superadmin/AllUsersListScreen";
import ImportPlayerProfileScreen from "../screens/superadmin/ImportPlayerProfileScreen";
import ImportTeamStatsScreen from "../screens/superadmin/ImportTeamStatsScreen";
import AdminDashboardScreen from "../screens/admin/AdminDashboardScreen";
import EditVenueDetailsScreen from "../screens/admin/EditVenueDetailsScreen";
import ManageVenueImagesScreen from "../screens/admin/ManageVenueImagesScreen";
import ManageCourtsScreen from "../screens/admin/ManageCourtsScreen";
import EditCourtScreen from "../screens/admin/EditCourtScreen";
import ManageCourtImagesScreen from "../screens/admin/ManageCourtImagesScreen";
import ManageFacilitiesScreen from "../screens/admin/ManageFacilitiesScreen";
import AdminSlotsScreen from "../screens/admin/AdminSlotsScreen";
import VenueBookingsScreen from "../screens/admin/VenueBookingsScreen";
import AdminReviewsScreen from "../screens/admin/AdminReviewsScreen";
import AdminAnalyticsScreen from "../screens/admin/AdminAnalyticsScreen";
import AdminNotificationsScreen from "../screens/admin/AdminNotificationsScreen";
import BoostVenueScreen from "../screens/admin/BoostVenueScreen";
import VenueOwnerRequestsScreen from "../screens/superadmin/VenueOwnerRequestsScreen";
import VenueOwnerRequestDetailScreen from "../screens/superadmin/VenueOwnerRequestDetailScreen";
import type { VenueEditingParamList } from "./adminTypes";

export type SuperAdminStackParamList = VenueEditingParamList & {
  AllVenuesList: undefined;
  CreateVenue: undefined;
  AllGamesList: undefined;
  AllGroupsList: undefined;
  AllTeamsList: undefined;
  AllClubsList: undefined;
  AllTrainingCampsList: undefined;
  AllEventsList: undefined;
  AdminModeration: undefined;
  AllUsersList: undefined;
  ImportPlayerProfile: undefined;
  ImportTeamStats: undefined;
  VenueOwnerRequests: undefined;
  VenueOwnerRequestDetail: { requestId: string };
};

const Stack = createNativeStackNavigator<SuperAdminStackParamList>();

// Reuses the exact same venue-editing screen components as AdminNavigator
// (imported from src/screens/admin/) — one implementation, two entry points.
export default function SuperAdminNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AllVenuesList" component={AllVenuesListScreen} />
      <Stack.Screen name="CreateVenue" component={CreateVenueScreen} />
      <Stack.Screen name="AssignAdmin" component={AssignAdminScreen} />
      <Stack.Screen name="AllGamesList" component={AllGamesListScreen} />
      <Stack.Screen name="AllGroupsList" component={AllGroupsListScreen} />
      <Stack.Screen name="AllTeamsList" component={AllTeamsListScreen} />
      <Stack.Screen name="AllClubsList" component={AllClubsListScreen} />
      <Stack.Screen name="AllTrainingCampsList" component={AllTrainingCampsListScreen} />
      <Stack.Screen name="AllEventsList" component={AllEventsListScreen} />
      <Stack.Screen name="AdminModeration" component={AdminModerationScreen} />
      <Stack.Screen name="AllUsersList" component={AllUsersListScreen} />
      <Stack.Screen name="ImportPlayerProfile" component={ImportPlayerProfileScreen} />
      <Stack.Screen name="ImportTeamStats" component={ImportTeamStatsScreen} />
      <Stack.Screen name="VenueOwnerRequests" component={VenueOwnerRequestsScreen} />
      <Stack.Screen name="VenueOwnerRequestDetail" component={VenueOwnerRequestDetailScreen} />
      <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} />
      <Stack.Screen name="EditVenueDetails" component={EditVenueDetailsScreen} />
      <Stack.Screen name="ManageVenueImages" component={ManageVenueImagesScreen} />
      <Stack.Screen name="ManageCourts" component={ManageCourtsScreen} />
      <Stack.Screen name="EditCourt" component={EditCourtScreen} />
      <Stack.Screen name="ManageCourtImages" component={ManageCourtImagesScreen} />
      <Stack.Screen name="ManageFacilities" component={ManageFacilitiesScreen} />
      <Stack.Screen name="AdminSlots" component={AdminSlotsScreen} />
      <Stack.Screen name="VenueBookings" component={VenueBookingsScreen} />
      <Stack.Screen name="AdminReviews" component={AdminReviewsScreen} />
      <Stack.Screen name="AdminAnalytics" component={AdminAnalyticsScreen} />
      <Stack.Screen name="AdminNotifications" component={AdminNotificationsScreen} />
      <Stack.Screen name="BoostVenue" component={BoostVenueScreen} />
    </Stack.Navigator>
  );
}
