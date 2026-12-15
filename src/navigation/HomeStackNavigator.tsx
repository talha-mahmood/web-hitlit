import { createNativeStackNavigator } from "@react-navigation/native-stack";
import HomeScreen from "../screens/main/HomeScreen";
import VenueDetailScreen from "../screens/venues/VenueDetailScreen";
import SlotPickerScreen from "../screens/venues/SlotPickerScreen";
import BookingCheckoutScreen from "../screens/venues/BookingCheckoutScreen";
import BookingConfirmationScreen from "../screens/venues/BookingConfirmationScreen";
import GamesListScreen from "../screens/games/GamesListScreen";
import CreateGameScreen from "../screens/games/CreateGameScreen";
import GameDetailScreen from "../screens/games/GameDetailScreen";
import GameChatScreen from "../screens/games/GameChatScreen";
import TeamChatScreen from "../screens/games/TeamChatScreen";
import EditGameScreen from "../screens/games/EditGameScreen";
import TournamentHubScreen from "../screens/games/TournamentHubScreen";
import TournamentTeamDetailScreen from "../screens/games/TournamentTeamDetailScreen";
import SquadsListScreen from "../screens/squads/SquadsListScreen";
import CreateSquadScreen from "../screens/squads/CreateSquadScreen";
import SquadDetailScreen from "../screens/squads/SquadDetailScreen";
import SquadChatScreen from "../screens/squads/SquadChatScreen";
import EditSquadScreen from "../screens/squads/EditSquadScreen";
import HostEventScreen from "../screens/events/HostEventScreen";
import ExploreEventsScreen from "../screens/events/ExploreEventsScreen";
import EventDetailScreen from "../screens/events/EventDetailScreen";
import EventChatScreen from "../screens/events/EventChatScreen";
import NotificationsScreen from "../screens/main/NotificationsScreen";
import DirectChatScreen from "../screens/players/DirectChatScreen";
import TeamChallengesScreen from "../screens/squads/TeamChallengesScreen";
import ChallengeTeamsScreen from "../screens/squads/ChallengeTeamsScreen";
import TeamChallengeDetailsScreen from "../screens/squads/TeamChallengeDetailsScreen";
import TeamFixtureDetailsScreen from "../screens/squads/TeamFixtureDetailsScreen";
import PlayersDashboardScreen from "../screens/players/PlayersDashboardScreen";
import PlayerProfileScreen from "../screens/players/PlayerProfileScreen";
import FollowingListScreen from "../screens/players/FollowingListScreen";
import ManualScoreScreen from "../screens/scorecard/ManualScoreScreen";
import NewMatchScreen from "../screens/scorecard/NewMatchScreen";
import LiveScoringScreen from "../screens/scorecard/LiveScoringScreen";
import FullScorecardScreen from "../screens/scorecard/FullScorecardScreen";
import PadelNewMatchScreen from "../screens/scorecard/PadelNewMatchScreen";
import PadelLiveScoringScreen from "../screens/scorecard/PadelLiveScoringScreen";
import TennisNewMatchScreen from "../screens/scorecard/TennisNewMatchScreen";
import TennisLiveScoringScreen from "../screens/scorecard/TennisLiveScoringScreen";
import BadmintonNewMatchScreen from "../screens/scorecard/BadmintonNewMatchScreen";
import BadmintonLiveScoringScreen from "../screens/scorecard/BadmintonLiveScoringScreen";
import PickleballNewMatchScreen from "../screens/scorecard/PickleballNewMatchScreen";
import PickleballLiveScoringScreen from "../screens/scorecard/PickleballLiveScoringScreen";
import TableTennisNewMatchScreen from "../screens/scorecard/TableTennisNewMatchScreen";
import TableTennisLiveScoringScreen from "../screens/scorecard/TableTennisLiveScoringScreen";
import FootballNewMatchScreen from "../screens/scorecard/FootballNewMatchScreen";
import FootballLiveScoringScreen from "../screens/scorecard/FootballLiveScoringScreen";
import type { SlotPickerParams, BookingCheckoutParams, BookingConfirmationParams } from "./bookingTypes";
import type { Database } from "../types/database.types";
import type { ScorecardPrefill } from "../lib/api/tournamentMatches";
import type { ManualScoreParams } from "../lib/manualScore";
import type { TeamFixturePrefill } from "../lib/api/teamChallenges";
import AddTeamScreen from "../screens/games/AddTeamScreen";
import type { CreateSquadRouteParams, AddTeamParams } from "./addTeamTypes";

export type HomeStackParamList = {
  HomeFeed: undefined;
  Notifications: undefined;
  TeamChallenges: { focusChallengeId?: string } | undefined;
  ChallengeTeams: { sportId?: string; opponentId?: string } | undefined;
  TeamChallengeDetails: { challengeId: string };
  TeamFixtureDetails: { fixtureId: string };
  VenueDetail: { venueId: string; forGameId?: string };
  SlotPicker: SlotPickerParams;
  BookingCheckout: BookingCheckoutParams;
  BookingConfirmation: BookingConfirmationParams;
  // Tournaments are reachable only from the Home screen's card, deliberately
  // hosted in this stack (not GamesStackNavigator) so browsing them never
  // highlights the Games tab icon. These reuse the exact same screens as the
  // Games tab; only the route name's parent stack differs.
  GamesList:
    // openCreate: set (to a fresh timestamp) by the tab bar's Create (+) menu
    // to open this screen's own Create Game / Create Tournament pop-up.
    | { sportId?: string; gameType?: Database["public"]["Enums"]["game_type_type"]; openCreate?: number }
    | undefined;
  CreateGame: { gameType?: Database["public"]["Enums"]["game_type_type"] } | undefined;
  GameDetail: { gameId: string };
  GameChat: { gameId: string; gameTitle?: string; isTournament?: boolean };
  TeamChat: { teamId: string; teamName?: string };
  EditGame: { gameId: string };
  // teamInviteId: open on the Join tab with that team-slot invite's popup.
  TournamentMatches: { gameId: string; teamInviteId?: string; initialTab?: "JOIN" };
  TournamentTeamDetail: { gameId: string; teamId: string };
  AddTeam: AddTeamParams;
  PlayersDashboard: undefined;
  // sportId/sportName: set when opened from Top Players with a sport filter on.
  PlayerProfile: { userId: string; sportId?: string; sportName?: string; openShare?: boolean };
  FollowingList: { userId: string; name?: string };
  DirectChat: { friendshipId: string; otherUserId?: string; otherUserName?: string };
  ManualScore: ManualScoreParams;
  NewMatch: { prefill?: ScorecardPrefill; teamFixture?: TeamFixturePrefill } | undefined;
  LiveScoring: { matchId: string; teamAName?: string; teamBName?: string };
  FullScorecard: { matchId: string };
  PadelNewMatch: { prefill?: ScorecardPrefill; teamFixture?: TeamFixturePrefill } | undefined;
  PadelLiveScoring: { matchId: string };
  TennisNewMatch: { prefill?: ScorecardPrefill; teamFixture?: TeamFixturePrefill } | undefined;
  TennisLiveScoring: { matchId: string };
  BadmintonNewMatch: { prefill?: ScorecardPrefill; teamFixture?: TeamFixturePrefill } | undefined;
  BadmintonLiveScoring: { matchId: string };
  PickleballNewMatch: { prefill?: ScorecardPrefill; teamFixture?: TeamFixturePrefill } | undefined;
  PickleballLiveScoring: { matchId: string };
  TableTennisNewMatch: { prefill?: ScorecardPrefill; teamFixture?: TeamFixturePrefill } | undefined;
  TableTennisLiveScoring: { matchId: string };
  FootballNewMatch: { prefill?: ScorecardPrefill; teamFixture?: TeamFixturePrefill } | undefined;
  FootballLiveScoring: { matchId: string };
  // Squads are reachable from the Home screen's "Venues near you"/squad
  // rows, hosted here for the same reason tournaments are above — so
  // browsing them never jumps the tab bar's highlight over to Community.
  SquadsList: undefined;
  // "Clubs near you" row — same SquadsListScreen, locked to club-type
  // squads only, same pattern CommunityStackNavigator's ExploreTrainingCamps
  // already uses for training camps.
  ExploreClubs: undefined;
  // "Teams near you" row — same pattern, locked to team-type squads.
  ExploreTeams: undefined;
  // "Training camps near you" row — same pattern, locked to training camps.
  ExploreTrainingCamps: undefined;
  CreateSquad: CreateSquadRouteParams;
  SquadDetail: { squadId: string; initialTab?: "manage"; showChallengeCta?: boolean };
  SquadChat: { squadId: string; squadName?: string };
  EditSquad: { squadId: string };
  // Events, same reasoning — reachable from the Home screen's "Events near
  // you" row, hosted here so browsing never jumps the tab bar's highlight
  // over to Community.
  HostEvent: undefined;
  ExploreEvents: undefined;
  EventDetail: { eventId: string };
  EventChat: { eventId: string; eventName?: string };
};

const Stack = createNativeStackNavigator<HomeStackParamList>();

export default function HomeStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeFeed" component={HomeScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="TeamChallenges" component={TeamChallengesScreen} />
      <Stack.Screen name="ChallengeTeams" component={ChallengeTeamsScreen} />
      <Stack.Screen name="TeamChallengeDetails" component={TeamChallengeDetailsScreen} />
      <Stack.Screen name="TeamFixtureDetails" component={TeamFixtureDetailsScreen} />
      <Stack.Screen name="VenueDetail" component={VenueDetailScreen} />
      <Stack.Screen name="SlotPicker" component={SlotPickerScreen} />
      <Stack.Screen name="BookingCheckout" component={BookingCheckoutScreen} />
      <Stack.Screen name="BookingConfirmation" component={BookingConfirmationScreen} />
      <Stack.Screen name="GamesList" component={GamesListScreen} />
      <Stack.Screen name="CreateGame" component={CreateGameScreen} />
      <Stack.Screen name="GameDetail" component={GameDetailScreen} />
      <Stack.Screen name="GameChat" component={GameChatScreen} />
      <Stack.Screen name="TeamChat" component={TeamChatScreen} />
      <Stack.Screen name="EditGame" component={EditGameScreen} />
      <Stack.Screen name="TournamentMatches" component={TournamentHubScreen} />
      <Stack.Screen name="TournamentTeamDetail" component={TournamentTeamDetailScreen} />
      <Stack.Screen name="AddTeam" component={AddTeamScreen} />
      <Stack.Screen name="PlayersDashboard" component={PlayersDashboardScreen} />
      <Stack.Screen name="PlayerProfile" component={PlayerProfileScreen} />
      <Stack.Screen name="FollowingList" component={FollowingListScreen} />
      <Stack.Screen name="DirectChat" component={DirectChatScreen} />
      <Stack.Screen name="ManualScore" component={ManualScoreScreen} />
      <Stack.Screen name="NewMatch" component={NewMatchScreen} />
      <Stack.Screen name="LiveScoring" component={LiveScoringScreen} />
      <Stack.Screen name="FullScorecard" component={FullScorecardScreen} />
      <Stack.Screen name="PadelNewMatch" component={PadelNewMatchScreen} />
      <Stack.Screen name="PadelLiveScoring" component={PadelLiveScoringScreen} />
      <Stack.Screen name="TennisNewMatch" component={TennisNewMatchScreen} />
      <Stack.Screen name="TennisLiveScoring" component={TennisLiveScoringScreen} />
      <Stack.Screen name="BadmintonNewMatch" component={BadmintonNewMatchScreen} />
      <Stack.Screen name="BadmintonLiveScoring" component={BadmintonLiveScoringScreen} />
      <Stack.Screen name="PickleballNewMatch" component={PickleballNewMatchScreen} />
      <Stack.Screen name="PickleballLiveScoring" component={PickleballLiveScoringScreen} />
      <Stack.Screen name="TableTennisNewMatch" component={TableTennisNewMatchScreen} />
      <Stack.Screen name="TableTennisLiveScoring" component={TableTennisLiveScoringScreen} />
      <Stack.Screen name="FootballNewMatch" component={FootballNewMatchScreen} />
      <Stack.Screen name="FootballLiveScoring" component={FootballLiveScoringScreen} />
      <Stack.Screen name="SquadsList" component={SquadsListScreen} />
      <Stack.Screen name="ExploreClubs">
        {(props) => <SquadsListScreen {...props} lockedGroupType="club" />}
      </Stack.Screen>
      <Stack.Screen name="ExploreTeams">
        {(props) => <SquadsListScreen {...props} lockedGroupType="team" />}
      </Stack.Screen>
      <Stack.Screen name="ExploreTrainingCamps">
        {(props) => <SquadsListScreen key="training_camp" {...props} lockedGroupType="training_camp" />}
      </Stack.Screen>
      <Stack.Screen name="CreateSquad" component={CreateSquadScreen} />
      <Stack.Screen name="SquadDetail" component={SquadDetailScreen} />
      <Stack.Screen name="SquadChat" component={SquadChatScreen} />
      <Stack.Screen name="EditSquad" component={EditSquadScreen} />
      <Stack.Screen name="HostEvent" component={HostEventScreen} />
      <Stack.Screen name="ExploreEvents" component={ExploreEventsScreen} />
      <Stack.Screen name="EventDetail" component={EventDetailScreen} />
      <Stack.Screen name="EventChat" component={EventChatScreen} />
    </Stack.Navigator>
  );
}
