import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import Home from './pages/Home'
import NavigationBar from './components/common/NavigationBar'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import './styles/recovery.css'
import Money from './pages/Money'
import Marketplace from './pages/Marketplace'
import Wallet from './pages/Wallet'
import Profile from './pages/Profile'
import NotFound from './pages/NotFound'
import Contacts from './pages/Contacts'
import OTP from './pages/OTP'
import TransactionConfirmation from './pages/TransactionConfirmation'
import SplashScreen from './pages/SplashScreen'
import Connexion from './pages/Connexion'
import Signup from './pages/Signup'
import SignupChat from './pages/signup/SignupChat';
import ForgotPassword from './pages/ForgotPassword'
import ChangePassword from './pages/ChangePassword'
import ModifierLeProfil from './pages/ModifierLeProfil'
import SingleProductPage from './pages/SingleProductPage'
import AjouterProduit from './pages/AjouterProduit'
import MesProduits from './pages/MesProduits'
import ModifierProduit from './pages/ModifierProduit'
import Abonnement from './pages/Abonnement'
import MesFilleuls from './pages/MesFilleuls'
import Classement from './pages/Classement'
import Formations from './pages/Formations'
import InstallPrompt from './components/pwa/InstallPrompt'
import AnnouncementPopup from './components/announcements/AnnouncementPopup'
import Header from './components/common/Header'
import { AffiliationProvider, useAffiliation } from './contexts/AffiliationContext'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { installGlobalTapFeedback } from './utils/feedback'
import VerifyOtp from './pages/VerifyOtp'
import ResetPassword from './pages/ResetPassword'
import VerifyEmailOtp from './pages/VerifyEmailOtp'
import ChangeEmail from './pages/ChangeEmail'
import ChangePhoneNumber from './pages/ChangePhoneNumber'
import ExtraNumbers from './pages/ExtraNumbers'
import PartnerSpace from './pages/PartnerSpace'
import WithdrawalOtpVerification from './pages/WithdrawalOtpVerification'
import RelanceNouveaux from './pages/RelanceNouveaux'
import RelanceCampagnes from './pages/RelanceCampagnes'
import NotificationSettings from './pages/NotificationSettings'
import NotificationInbox from './pages/NotificationInbox'
import RelanceSmsLinks from './pages/RelanceSmsLinks'
import ActivationBalance from './pages/ActivationBalance'
import PublicLanding from './pages/PublicLanding'
import SalesPage from './pages/SalesPage'
import PublicTerms from './pages/PublicTerms'
import PublicPrivacy from './pages/PublicPrivacy'
import PublicLegal from './pages/PublicLegal'
import MyData from './pages/MyData'
import PrivacyNotices from './components/privacy/PrivacyNotices'
import SsoAuthorize from './pages/SsoAuthorize'
import { useQueryClient } from '@tanstack/react-query'
import { TourProvider } from './components/common/TourProvider'
import { RelanceProvider } from './contexts/RelanceContext'
import { SocketProvider } from './contexts/SocketContext'
import Chat from './pages/Chat'
import CompleteProfile from './pages/CompleteProfile'
import AdsLaunchGate from './components/ads/AdsLaunchGate'
import AdsNetwork from './pages/AdsNetwork'
import AdsNetworkDiffuseurOnboarding from './pages/AdsNetworkDiffuseurOnboarding'
import AdsNetworkDiffuseur from './pages/AdsNetworkDiffuseur'
import AdsNetworkAnnonceurOnboarding from './pages/AdsNetworkAnnonceurOnboarding'
import AdsNetworkAnnonceur from './pages/AdsNetworkAnnonceur'
import AdsNetworkCampaignForm from './pages/AdsNetworkCampaignForm'
import AdsNetworkFreeAdForm from './pages/AdsNetworkFreeAdForm'
import InvestHome from './pages/invest/InvestHome'
import InvestAccount from './pages/invest/InvestAccount'
import InvestPortfolio from './pages/invest/InvestPortfolio'
import InvestStatement from './pages/invest/InvestStatement'
import InvestMarket from './pages/invest/InvestMarket'
import { RequireAuth, RequireSubscription, useSubscriptionStatus } from './components/common/RouteGuards'
import { ANNONCEUR_HOME, isAnnonceurAccount } from './utils/annonceur'
import SbcLove from './pages/SbcLove'
import Events from './pages/Events'
import EventDetail from './pages/EventDetail'
import EventCheckout from './pages/EventCheckout'
import EventOrderConfirmation from './pages/EventOrderConfirmation'
import EventParticipants from './pages/EventParticipants'
import MyTickets from './pages/MyTickets'
import MyTicketScreen from './pages/MyTicketScreen'
import OrganizerHub from './pages/OrganizerHub'
import OrganizerEventForm from './pages/OrganizerEventForm'
import AnimationHub from './pages/animation/AnimationHub'
import ChallengeEditor from './pages/animation/ChallengeEditor'
import RewardEditor from './pages/animation/RewardEditor'
import TeamEvents from './pages/animation/TeamEvents'
import ChallengePage from './pages/animation/ChallengePage'
import CandidatePage from './pages/animation/CandidatePage'
import RegisterChallenge from './pages/animation/RegisterChallenge'
import LiveBoard from './pages/animation/LiveBoard'
import ChallengeResults from './pages/animation/ChallengeResults'
import VotePaymentStatus from './pages/animation/VotePaymentStatus'
import MyChallenges from './pages/animation/MyChallenges'
import JuryHome from './pages/animation/JuryHome'
import JuryScoring from './pages/animation/JuryScoring'
import AcceptInvite from './pages/animation/AcceptInvite'
import DrawProof from './pages/animation/DrawProof'
import OrganizerScanner from './pages/OrganizerScanner'
import TicketResaleForm from './pages/TicketResaleForm'
import ResaleMarket from './pages/ResaleMarket'
import OrganizerFinances from './pages/OrganizerFinances'
import OpenDispute from './pages/OpenDispute'
import MyDisputes from './pages/MyDisputes'
import ImpactChallenge from './pages/ImpactChallenge'
import ImpactCandidate from './pages/ImpactCandidate'
import ImpactBoard from './pages/ImpactBoard'
import ImpactCandidateProfile from './pages/ImpactCandidateProfile'
import ImpactFinal from './pages/ImpactFinal'
import ImpactJury from './pages/ImpactJury'
import ImpactTombola from './pages/ImpactTombola'
import ImpactTombolaProof from './pages/ImpactTombolaProof'
import ImpactShowcase from './pages/ImpactShowcase'
import ImpactShowcasePage from './pages/ImpactShowcasePage'
import HelpHome from './pages/help/HelpHome'
import HelpAssistant from './pages/help/HelpAssistant'
import HelpArticle from './pages/help/HelpArticle'
import HelpActivation from './pages/help/HelpActivation'
import HelpWithdrawals from './pages/help/HelpWithdrawals'
import HelpWithdrawal from './pages/help/HelpWithdrawal'
import HelpContact from './pages/help/HelpContact'
import HelpTickets from './pages/help/HelpTickets'
import HelpNewTicket from './pages/help/HelpNewTicket'
import HelpTicket from './pages/help/HelpTicket'
import GuestTicketPage from './pages/help/GuestTicketPage'
import GuestIdentityPage from './pages/help/GuestIdentityPage'
import HelpIdentity from './pages/help/HelpIdentity'
import { prepareRobotAnswer, shouldPrepareOn } from './utils/robotCheck'
import { onRouteChange } from './utils/appUpdate'
import { useSessionReplay } from './services/sessionReplay'
import { setAssistRoute } from './services/remoteAssist'
import RemoteAssistBanner from './components/security/RemoteAssistBanner'
import AccountSuspended from './pages/AccountSuspended'
import { ACCOUNT_BANNED_EVENT, ACCOUNT_BANNED_PATH, bannedState, type AccountBannedDetail } from './components/security/accountBanned'

function AppContent() {
  const location = useLocation();
  const { setAffiliationCode } = useAffiliation();
  const { isAuthenticated, loading: authLoading, logout, user: authUser } = useAuth();
  // Support session replay (OpenReplay): records every visit from the start, with the member's id
  // once signed in (waits for the restored session so it is one recording); off unless configured.
  // The profile comes back with `_id` (the typed `id` is often missing).
  useSessionReplay(isAuthenticated ? (authUser?.id ?? authUser?._id) : null, !authLoading);
  // Live assistance: no remote control on sensitive screens (services/remoteAssist.ts).
  useEffect(() => { setAssistRoute(location.pathname); }, [location.pathname]);
  const { isSubscribed, isLoading: subscriptionLoading } = useSubscriptionStatus();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // A suspended account (403 ACCOUNT_BANNED, components/security/accountBanned.ts): AuthContext
  // forgets the session, and the app shows /compte-suspendu, which calls no member route.
  const pathRef = useRef(location.pathname);
  pathRef.current = location.pathname;
  useEffect(() => {
    const onBanned = (e: Event) => {
      if (pathRef.current === ACCOUNT_BANNED_PATH) return;
      navigate(ACCOUNT_BANNED_PATH, { replace: true, state: bannedState((e as CustomEvent<AccountBannedDetail>).detail?.message) });
    };
    window.addEventListener(ACCOUNT_BANNED_EVENT, onBanned);
    return () => window.removeEventListener(ACCOUNT_BANNED_EVENT, onBanned);
  }, [navigate]);
  // Nothing of the member's stays cached once that page shows (the pages that held it are gone).
  useEffect(() => {
    if (location.pathname === ACCOUNT_BANNED_PATH) queryClient.clear();
  }, [location.pathname, queryClient]);

  // Anti-robot check (utils/robotCheck.ts): solve one answer ahead on the pages that lead to a
  // sensitive action, so signing in, a withdrawal or a change does not wait for it.
  useEffect(() => {
    if (shouldPrepareOn(location.pathname)) prepareRobotAnswer();
  }, [location.pathname]);

  // A newer deploy is loaded on a page change, never mid-form (utils/appUpdate.ts).
  useEffect(() => {
    onRouteChange(location.state != null);
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drop all React Query cache when the authenticated user changes (login,
  // logout, account switch). Without this, the previous user's "active"
  // subscription state could linger for up to gcTime and let the next user
  // briefly skip the paywall on a shared device.
  // Mongoose objects use _id; some endpoints add an `id` virtual, some don't.
  // Cover both so the effect actually fires on login/logout.
  // A LAYOUT effect: on a page opened directly (or refreshed), AuthProvider's user and the end of
  // its loading land in one render, so the page mounts in this same commit. Layout effects run
  // before any query subscribes; a plain effect ran after, cancelling the page's first queries
  // without an error (endless loading).
  const authUserId =
    (authUser as { id?: string; _id?: string } | null)?.id ??
    (authUser as { id?: string; _id?: string } | null)?._id ??
    null;
  const lastUserIdRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (lastUserIdRef.current !== authUserId) {
      queryClient.clear();
      lastUserIdRef.current = authUserId;
    }
  }, [authUserId, queryClient]);

  // Light vibration on every button and link. One delegated listener, because
  // there is no shared Button component to hang it off.
  useEffect(() => installGlobalTapFeedback(), []);

  // One-time cleanup: a previous build wrote a permanent
  // localStorage.splashViewed flag that incorrectly suppressed the splash on
  // cold opens. Drop it so users always see onboarding again on fresh visits.
  useEffect(() => {
    if (localStorage.getItem('splashViewed')) {
      localStorage.removeItem('splashViewed');
    }
  }, []);

  // Capture affiliation code from the URL early — used by Signup.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const affiliationCodeFromUrl = params.get('affiliationCode');
    if (affiliationCodeFromUrl) {
      setAffiliationCode(affiliationCodeFromUrl);
    }
  }, [location.search, setAffiliationCode]);

  // Post-activation profile-completion nudge: subscribed users who haven't
  // filled in profession/interests land on /complete-profile once. The
  // paywall guards above keep unauthenticated and unsubscribed users from
  // ever reaching '/' so this only runs in the right state. /sso/authorize
  // is public and route-level — it doesn't need any whitelist entry here.
  useEffect(() => {
    if (
      isAuthenticated &&
      !subscriptionLoading &&
      isSubscribed &&
      location.pathname === '/' &&
      authUser &&
      !authUser.profession &&
      (!authUser.interests || authUser.interests.length === 0) &&
      !localStorage.getItem('profileCompletionDone') &&
      !localStorage.getItem('profileCompletionSkipped')
    ) {
      window.location.replace('/complete-profile');
    }
  }, [
    isAuthenticated,
    subscriptionLoading,
    isSubscribed,
    location.pathname,
    authUser,
  ]);

  // Authenticated users have no business on /splash-screen — push them home.
  // Done with <Navigate>-equivalent: we only render this in the route element
  // tree below, but for the standalone /splash-screen public route we still
  // want this side-effect. window.location.replace is intentional here to
  // hard-reset the splash carousel state.
  useEffect(() => {
    if (location.pathname === '/splash-screen' && isAuthenticated && !authLoading) {
      window.location.replace('/');
    }
  }, [location.pathname, isAuthenticated, authLoading]);

  // Subscribed users land on / when they hit /connexion, and leave /abonnement
  // at the moment they activate — NOT whenever they are subscribed. Bouncing
  // every subscriber off /abonnement made the page unreachable from the sidebar
  // and locked Classique members out of the upgrade to Ciblé.
  const wasSubscribed = useRef<boolean | null>(null);
  const authIsAnnonceur = isAnnonceurAccount(authUser);
  useEffect(() => {
    if (!isAuthenticated || subscriptionLoading) return;
    const justActivated = wasSubscribed.current === false && isSubscribed;
    wasSubscribed.current = isSubscribed;
    if (location.pathname === '/connexion') {
      // An advertiser without a pack goes to their campaigns, not to the packs.
      window.location.replace(isSubscribed ? '/' : authIsAnnonceur ? ANNONCEUR_HOME : '/abonnement');
    } else if (location.pathname === '/abonnement' && justActivated) {
      window.location.replace('/');
    }
  }, [isAuthenticated, subscriptionLoading, isSubscribed, location.pathname, authIsAnnonceur]);

  // Logout button for unsubscribed users (so they can switch accounts from
  // /abonnement). The paywall guard means anyone seeing this is logged in.
  // Not on the sign-up chat: right after the code it is logged in but still
  // asking the optional profile questions, and the button would cover its header.
  // Pack Winner sales pages (/p/<code>) are public marketing pages, like /a-propos.
  const isSalesPage = location.pathname.startsWith('/p/');
  // « SBC Impact » (Impact Challenge phase 5) is public: the finalists' pages are shared outside SBC.
  // A visitor without an account gets no member header; a member keeps it.
  const isShowcase = location.pathname === '/impact' || location.pathname.startsWith('/impact/');
  // The advertiser pages are open without a pack. For someone without one, the
  // member header leads only to pages they cannot open, so it is hidden there,
  // and the advertiser dashboard carries its own « Se déconnecter ».
  const isAdsPage = location.pathname.startsWith('/ads-network');
  const nonMemberOnAds = isAdsPage && isAuthenticated && !subscriptionLoading && !isSubscribed;
  // « Aide » is open without a pack (a member whose account is not activated
  // needs it most). Same rule as the advertiser pages: no member header for
  // someone without a pack, and its own back buttons instead of « Se déconnecter ».
  const isHelpPage = location.pathname === '/aide' || location.pathname.startsWith('/aide/');
  const nonMemberOnHelp = isHelpPage && isAuthenticated && !subscriptionLoading && !isSubscribed;
  // A juror from outside SBC (no pack) scores the final from /impact-challenge/jury: no member header there.
  const nonMemberOnJury = location.pathname === '/impact-challenge/jury' && isAuthenticated && !subscriptionLoading && !isSubscribed;

  // SBC Invest: any registered member can buy parts, a pack or not. Same rule again.
  const isInvestPage = location.pathname === '/invest' || location.pathname.startsWith('/invest/');
  const nonMemberOnInvest = isInvestPage && isAuthenticated && !subscriptionLoading && !isSubscribed;

  const showLogout = isAuthenticated && !subscriptionLoading && !isSubscribed && location.pathname !== '/signup' && !isSalesPage && !isAdsPage && !isHelpPage && !isInvestPage && !isShowcase;

  // Check if we're in a chat conversation (has conversation query param)
  const isInChatConversation = location.pathname === '/chat' && new URLSearchParams(location.search).has('conversation');

  // The header is app-wide and fixed. It is hidden only where a member app bar
  // has no meaning: the auth/onboarding flows, the public marketing pages, and
  // inside a chat conversation, which owns the whole viewport.
  const HEADERLESS = [
    '/splash-screen', '/connexion', '/signup', '/signup/formulaire', '/forgot-password', '/reset-password',
    '/reset-password-otp', '/verify-otp', '/verify-email-otp', '/otp', '/complete-profile',
    '/a-propos', '/conditions', '/confidentialite', '/mentions-legales', '/sso/authorize',
    '/withdrawal-otp-verification', '/signaler-un-probleme', ACCOUNT_BANNED_PATH,
  ];
  // A support request is a chat (WhatsApp-like): it owns the whole screen too.
  const isInSupportChat = (/^\/aide\/demandes\/[^/]+$/.test(location.pathname) && location.pathname !== '/aide/demandes/nouvelle') || location.pathname.startsWith('/signaler-un-probleme/suivi/');
  const hideHeader = HEADERLESS.includes(location.pathname) || location.pathname.startsWith('/signaler-un-probleme/') || isSalesPage || isInChatConversation || isInSupportChat || nonMemberOnAds || nonMemberOnHelp || nonMemberOnInvest || nonMemberOnJury || (isShowcase && (!isAuthenticated || (!subscriptionLoading && !isSubscribed)));

  const hideNav = location.pathname === '/filleuls' || location.pathname === '/abonnement' || location.pathname === '/single-product' || location.pathname === '/profile' || location.pathname === '/contacts' || location.pathname === '/otp' || location.pathname === '/transaction-confirmation' || location.pathname === '/splash-screen' || location.pathname === '/connexion' || location.pathname === '/signup' || location.pathname === '/signup/formulaire' || location.pathname === '/forgot-password' || location.pathname === '/change-password' || location.pathname === '/modifier-le-profil' || location.pathname === '/ajouter-produit' || location.pathname === '/mes-produits' || location.pathname.startsWith('/modifier-produit/') || location.pathname === '/verify-otp' || location.pathname === '/reset-password' || location.pathname === '/reset-password-otp' || location.pathname === '/verify-email-otp' || location.pathname === '/modifier-email' || location.pathname === '/change-email' || location.pathname === '/change-phone' || location.pathname === '/numeros-supplementaires' || location.pathname === '/changer-mot-de-passe' || location.pathname === '/withdrawal-otp-verification' || location.pathname.startsWith('/relance') || location.pathname.startsWith('/notifications') || location.pathname === '/activation-balance' || location.pathname === '/complete-profile' || location.pathname === '/a-propos' || location.pathname === '/conditions' || location.pathname === '/confidentialite' || location.pathname === '/mentions-legales' || location.pathname === '/mes-donnees' || location.pathname === ACCOUNT_BANNED_PATH || location.pathname.startsWith('/signaler-un-probleme') || location.pathname === '/sso/authorize' || location.pathname.startsWith('/ads-network') || location.pathname.startsWith('/impact-challenge') || isShowcase || isHelpPage || isInvestPage || location.pathname.startsWith('/events/organizer/') && location.pathname.endsWith('/scanner') || isSalesPage || isInChatConversation || /^\/events\/organizer\/[^/]+\/animation\/(defis|recompenses)\//.test(location.pathname) || (location.pathname.startsWith('/events/') && location.pathname.endsWith('/live'));
  // The nav is a fixed pill ~68px tall at bottom-3, so the space it covers must
  // be reserved by whatever scrolls underneath. Done here rather than per page:
  // the nav is rendered globally, so every page showing it needs the padding,
  // and four shipped without it (Wallet, Money, PartnerSpace, AdsPack) — the
  // Wallet "Voir toutes les transactions" button sat underneath the pill.
  return (
    <div className={`bg-white relative ${hideNav ? '' : 'pb-24'}`}>
      <RemoteAssistBanner />
      {showLogout && (
        <button
          onClick={async () => { await logout(); window.location.replace('/connexion'); }}
          className="absolute top-4 right-4 bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-xl z-50"
        >
          Se déconnecter
        </button>
      )}
      {!hideHeader && <Header />}
      <Routes>
        {/* Public — accessible to anyone (logged in or not). Includes /otp
            because it serves signup-OTP and login-OTP flows where no token
            has been issued yet (along with the post-login withdrawal OTP
            which is reached while authenticated — public is the union). */}
        <Route path="/splash-screen" element={<SplashScreen />} />
        <Route path="/connexion" element={<Connexion />} />
        <Route path="/signup" element={<SignupChat />} />
        <Route path="/signup/formulaire" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-otp" element={<VerifyOtp />} />
        <Route path="/verify-email-otp" element={<VerifyEmailOtp />} />
        <Route path="/otp" element={<OTP />} />
        <Route path="/a-propos" element={<PublicLanding />} />
        {/* A Pack Winner member's sales page: a prospect signs up under them. */}
        <Route path="/p/:code" element={<SalesPage />} />
        {/* « SBC Impact »: the Impact Challenge finalists' pages, public (no member data; shared outside SBC).
            The showcase notifications open /impact. */}
        <Route path="/impact" element={<ImpactShowcase />} />
        <Route path="/impact/:id" element={<ImpactShowcasePage />} />
        <Route path="/conditions" element={<PublicTerms />} />
        <Route path="/confidentialite" element={<PublicPrivacy />} />
        <Route path="/mentions-legales" element={<PublicLegal />} />
        {/* « Signaler un problème » without an account (people who cannot sign in); prefilled when signed in. */}
        <Route path="/signaler-un-probleme" element={<HelpNewTicket />} />
        <Route path="/signaler-un-probleme/suivi/:id" element={<GuestTicketPage />} />
        <Route path="/signaler-un-probleme/identite/:id" element={<GuestIdentityPage />} />
        <Route path="/sso/authorize" element={<SsoAuthorize />} />
        {/* A suspended account (403 ACCOUNT_BANNED): public, calls no member route, so it cannot loop. */}
        <Route path={ACCOUNT_BANNED_PATH} element={<AccountSuspended />} />
        {/* SBC Event animation — read-only screens that must open without an
            account: the live board on a venue's screen/projector, published
            results, and the public proof of a random draw. */}
        <Route path="/events/:slug/defis/:cslug/live" element={<LiveBoard />} />
        <Route path="/events/:slug/defis/:cslug/resultats" element={<ChallengeResults />} />
        <Route path="/events/tirages/:drawId" element={<DrawProof />} />

        {/* Auth required — accessible to unactivated users so they can pay,
            update their profile, etc. */}
        <Route element={<RequireAuth />}>
          <Route path="/abonnement" element={<Abonnement />} />
          <Route path="/changer-abonnement" element={<Abonnement />} />
          <Route path="/complete-profile" element={<CompleteProfile />} />
          <Route path="/change-password" element={<ChangePassword />} />
          <Route path="/modifier-email" element={<ChangeEmail />} />
          <Route path="/change-phone" element={<ChangePhoneNumber />} />
          {/* Extra WhatsApp numbers for the SBC contacts file (Pack Winner slots). */}
          <Route path="/numeros-supplementaires" element={<ExtraNumbers />} />
          <Route path="/withdrawal-otp-verification" element={<WithdrawalOtpVerification />} />
          {/* Data rights (APDP): download, contact sharing, deletion. Open to
              members without a subscription too, and to those who refuse the
              consent window (it never covers this page). */}
          <Route path="/mes-donnees" element={<MyData />} />
          {/* /transaction-confirmation is the post-payment landing page. The
              user just paid; their subscription may not have propagated yet
              (webhook delay) so we don't paywall them here. */}
          <Route path="/transaction-confirmation" element={<TransactionConfirmation />} />
          {/* SBC Support « Aide »: FAQ, assistant, activation check, withdrawal
              status, requests to an agent. Under RequireAuth only — a member
              whose account is not activated must be able to ask for help. */}
          <Route path="/aide" element={<HelpHome />} />
          <Route path="/aide/assistant" element={<HelpAssistant />} />
          <Route path="/aide/articles/:slug" element={<HelpArticle />} />
          <Route path="/aide/activation" element={<HelpActivation />} />
          <Route path="/aide/retraits" element={<HelpWithdrawals />} />
          <Route path="/aide/retraits/:id" element={<HelpWithdrawal />} />
          <Route path="/aide/contact" element={<HelpContact />} />
          <Route path="/aide/identite" element={<HelpIdentity />} />
          <Route path="/aide/demandes" element={<HelpTickets />} />
          <Route path="/aide/demandes/nouvelle" element={<HelpNewTicket />} />
          <Route path="/aide/demandes/:id" element={<HelpTicket />} />
          {/* SBC Invest: parts of SBC accounts. Open to every registered member, a pack or
              not; the server decides who may buy. The notifications open /invest/portefeuille. */}
          <Route path="/invest" element={<InvestHome />} />
          <Route path="/invest/comptes/:id" element={<InvestAccount />} />
          <Route path="/invest/portefeuille" element={<InvestPortfolio />} />
          <Route path="/invest/releves/:id" element={<InvestStatement />} />
          <Route path="/invest/revente" element={<InvestMarket />} />
          {/* SBC Impact Challenge jury (Phase 3): a login, not a pack — jurors can be outside
              personalities with an SBC account. The jurors' notifications open it. */}
          <Route path="/impact-challenge/jury" element={<ImpactJury />} />
          {/* The advertiser pages need a login, not a pack (Rufus, 2026-11-13:
              requiring the pack was costing campaigns). The hub and the
              diffuseur pages stay paywalled below: diffuseurs earn money, and
              that is a member benefit. Same launch gate as the rest. */}
          <Route element={<AdsLaunchGate />}>
            <Route path="/ads-network/annonceur/onboarding" element={<AdsNetworkAnnonceurOnboarding />} />
            <Route path="/ads-network/annonceur/nouvelle-campagne" element={<AdsNetworkCampaignForm />} />
            {/* Same form, prefilled. What it lets you change depends on the status. */}
            <Route path="/ads-network/annonceur/campagne/:id/modifier" element={<AdsNetworkCampaignForm />} />
            <Route path="/ads-network/annonceur" element={<AdsNetworkAnnonceur />} />
            {/* Free « annonce solidaire » (avis de recherche, collecte): a login, nothing to pay. */}
            <Route path="/ads-network/annonce-solidaire" element={<AdsNetworkFreeAdForm />} />
            <Route path="/ads-network/annonce-solidaire/:id/modifier" element={<AdsNetworkFreeAdForm />} />
          </Route>
        </Route>

        {/* Paywalled — must be logged in AND have an active subscription. */}
        <Route element={<RequireSubscription />}>
          <Route path="/" element={<Home />} />
          <Route path="/money" element={<Money />} />
          {/* "Packs publicité" was retired (Rufus, 2026-11-07); old links land on the packs. */}
          <Route path="/ads-pack" element={<Navigate to="/abonnement" replace />} />
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/wallet" element={<Wallet />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/modifier-le-profil" element={<ModifierLeProfil />} />
          <Route path="/single-product/:id" element={<SingleProductPage />} />
          <Route path="/ajouter-produit" element={<AjouterProduit />} />
          <Route path="/mes-produits" element={<MesProduits />} />
          <Route path="/modifier-produit/:id" element={<ModifierProduit />} />
          <Route path="/filleuls" element={<MesFilleuls />} />
          <Route path="/classement" element={<Classement />} />
          <Route path="/formations" element={<Formations />} />
          <Route path="/partenaire" element={<PartnerSpace />} />
          <Route path="/notifications" element={<NotificationInbox />} />
          <Route path="/notifications/reglages" element={<NotificationSettings />} />
          <Route path="/relance" element={<RelanceNouveaux />} />
          <Route path="/relance/campagnes" element={<RelanceCampagnes />} />
          <Route path="/relance/sms-links" element={<RelanceSmsLinks />} />
          <Route path="/activation-balance" element={<ActivationBalance />} />
          <Route path="/chat" element={<Chat />} />
          {/* SBC Love. The weekly window and the kill-switch are enforced by
              sbclove-service; the page reflects them, it does not gate on them. */}
          <Route path="/sbclove" element={<SbcLove />} />
          {/* SBC Impact Challenge: vote for the entrepreneur of the month. The
              voting window and the ticket cap are enforced by tombola-service. */}
          <Route path="/impact-challenge" element={<ImpactChallenge />} />
          {/* SBC Impact Challenge v2: qualification and candidate space (event-service
              /api/tickets/impact). The notifications open this page. */}
          <Route path="/impact-challenge/candidat" element={<ImpactCandidate />} />
          {/* Phase 2: the competition's board and a candidate's page (votes). The buyers'
              notifications open the board; the candidates' open /impact-challenge/candidat. */}
          <Route path="/impact-challenge/candidats" element={<ImpactBoard />} />
          <Route path="/impact-challenge/candidats/:id" element={<ImpactCandidateProfile />} />
          {/* Phase 3: the live final screen (also on the big screen). The finalists' result notices open it. */}
          <Route path="/impact-challenge/finale" element={<ImpactFinal />} />
          {/* Phase 4: SBC Tombola (live draw, my tickets, history) and the draw's proof. The winners'
              notification opens it. Not the old monthly tombola of tombola-service. */}
          <Route path="/impact-challenge/tombola" element={<ImpactTombola />} />
          <Route path="/impact-challenge/tombola/preuve/:drawId" element={<ImpactTombolaProof />} />
          {/* SBC Ads Network. The hub and the diffuseur pages are paywalled
              (diffuseurs are paid); the advertiser pages are not (RequireAuth). */}
          {/* Every Ads Network screen sits behind the launch gate — a
              bookmarked sub-page must not slip past it. */}
          {/* SBC Event — ticketing + resale */}
          <Route path="/events" element={<Events />} />
          <Route path="/events/revente" element={<ResaleMarket />} />
          <Route path="/events/commande/:orderId" element={<EventOrderConfirmation />} />
          <Route path="/events/mes-billets" element={<MyTickets />} />
          <Route path="/events/mes-billets/:id" element={<MyTicketScreen />} />
          <Route path="/events/mes-billets/:id/revendre" element={<TicketResaleForm />} />
          <Route path="/events/signaler" element={<OpenDispute />} />
          <Route path="/events/mes-disputes" element={<MyDisputes />} />
          <Route path="/events/organizer" element={<OrganizerHub />} />
          <Route path="/events/organizer/finances" element={<OrganizerFinances />} />
          <Route path="/events/organizer/nouveau" element={<OrganizerEventForm />} />
          <Route path="/events/organizer/:id" element={<OrganizerEventForm />} />
          <Route path="/events/organizer/:id/participants" element={<EventParticipants />} />
          <Route path="/events/organizer/:id/scanner" element={<OrganizerScanner />} />
          {/* SBC Event — Animation & Engagement (challenges, votes, rewards) */}
          <Route path="/events/organizer/:id/animation" element={<AnimationHub />} />
          <Route path="/events/organizer/:id/animation/defis/:cid" element={<ChallengeEditor />} />
          <Route path="/events/organizer/:id/animation/recompenses/:rid" element={<RewardEditor />} />
          <Route path="/events/equipe" element={<TeamEvents />} />
          <Route path="/events/mes-defis" element={<MyChallenges />} />
          <Route path="/events/votes/:txId" element={<VotePaymentStatus />} />
          <Route path="/events/jury" element={<JuryHome />} />
          <Route path="/events/jury/:cid" element={<JuryScoring />} />
          <Route path="/events/invitation/:token" element={<AcceptInvite />} />
          <Route path="/events/:slug/defis/:cslug" element={<ChallengePage />} />
          <Route path="/events/:slug/defis/:cslug/candidats/:number" element={<CandidatePage />} />
          <Route path="/events/:slug/defis/:cslug/participer" element={<RegisterChallenge />} />
          <Route path="/events/:slug" element={<EventDetail />} />
          <Route path="/events/:slug/checkout" element={<EventCheckout />} />

          {/* The advertiser pages are under RequireAuth above. */}
          <Route element={<AdsLaunchGate />}>
          <Route path="/ads-network" element={<AdsNetwork />} />
          <Route path="/ads-network/diffuseur/onboarding" element={<AdsNetworkDiffuseurOnboarding />} />
          <Route path="/ads-network/diffuseur" element={<AdsNetworkDiffuseur />} />
          </Route>
        </Route>

        {/* Anything unmatched. Without this a wrong link renders a blank page
            the user cannot get out of. */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      {!hideNav && <NavigationBar />}
      {/* Consent window and cookie notice; the install prompt waits until neither shows. */}
      <PrivacyNotices raised={!hideNav || isSalesPage} popup={<AnnouncementPopup />} whenClear={!hideNav && <InstallPrompt />} />
    </div>
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <SocketProvider>
          <AffiliationProvider>
            <RelanceProvider>
              <TourProvider>
                <AppContent />
              </TourProvider>
            </RelanceProvider>
          </AffiliationProvider>
        </SocketProvider>
      </AuthProvider>
    </MotionConfig>
  )
}

export default App
