// ValueWeave — interface text. English only (Phase 3, static site).
//
// The site used to switch its interface between English and Telugu at runtime,
// with the choice kept in browser storage. Decision 4 made the public site
// English-only with canonical English URLs, so the switch, the stored
// preference and the Telugu interface dictionary are gone. Content keeps its
// own language: Telugu research articles are still Telugu (their bodies are
// marked lang="te").
//
// The API is unchanged — `t(key, fallback)` and `useLanguage()` — so the
// components that call it did not need to change. `useLanguage` no longer holds
// state and is safe anywhere.

export const SUPPORTED_LANGUAGES = ["en"];
export const DEFAULT_LANGUAGE = "en";

/** Always English. Kept so existing callers keep working. */
export function getStoredLanguage() {
  return DEFAULT_LANGUAGE;
}

/** No-op: there is no language choice any more. */
export function setLanguage() {}

export function useLanguage() {
  return { language: DEFAULT_LANGUAGE, setLanguage, t: (key, fallback = null) => t(key, DEFAULT_LANGUAGE, fallback) };
}

export function getLanguageLabel(lang) {
  return { en: "English" }[lang] || lang;
}

/**
 * Format a missing key into a clean, human-readable string.
 * Strips namespace prefix (e.g., "nav.", "btn.") and converts kebab/snake_case to Title Case.
 */
export function humanizeKey(key) {
  if (!key || typeof key !== "string") return "";
  const stripped = key.replace(/^[a-zA-Z0-9_-]+\./, "");
  return stripped
    .replace(/[-_.]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Interface text for a key: the English dictionary entry, else the given
 * fallback, else a clean label made from the key (never a raw key).
 * The second parameter is ignored and kept for existing callers.
 */
export function t(key, _language = null, fallback = null) {
  if (!key) return "";
  const english = TRANSLATION_DICTIONARY.en;
  if (english && english[key]) return english[key];
  if (fallback && typeof fallback === "string") return fallback;
  return humanizeKey(key);
}

/**
 * Curated translations for ValueWeave UI.
 * Only UI labels and reusable strings.
 * Factual knowledge (skills, schemes, districts, etc.) are NOT translated.
 */
export const TRANSLATION_DICTIONARY = {
  en: {
    'signin.welcome_back': 'Welcome back',
    'signin.desc': 'Sign in to your ValueWeave account to access your dashboard, connections, and opportunities.',
    'getstarted.title_1': 'What brings you to',
    'getstarted.title': 'What brings you to ValueWeave?',
    'getstarted.subtitle': 'An account is for working with people — collaborators, teams and posting your own ideas. Pick what fits best.',
    'getstarted.explore_free_title': 'Just want to look around?',
    'getstarted.explore_free_desc': 'Every skill, scheme, business idea and district is free to read — no account, no sign-in.',
    'getstarted.explore_free_cta': 'Explore without an account →',
    'getstarted.no_password': "We'll sign you in with Google. No password needed.",
    'onboarding.title_1': 'Tell us about',
    'onboarding.title_2': 'you',
    'onboarding.subtitle': 'Two minutes. We use this to suggest skills, schemes and businesses that fit you.',
    'onboarding.name_label': 'Your name',
    'onboarding.name_placeholder': 'e.g. Arjun Patil',
    'onboarding.city_label': 'City',
    'onboarding.city_placeholder': 'e.g. Hyderabad, Telangana',
    'onboarding.skills_label': 'Skills',
    'onboarding.skills_hint': 'What do you do best? Add 3–6 skills.',
    'onboarding.interests_label': 'Interests',
    'onboarding.interests_hint': "Domains you're excited about.",
    'onboarding.looking_for_label': "I'm here to…",
    'onboarding.bio_label': 'Short bio',
    'onboarding.bio_hint': 'One or two sentences about what you build.',
    'onboarding.bio_placeholder': 'e.g. Electronics diploma holder building EV charging stations in tier-2 cities.',
    'onboarding.add_btn': 'Add',
    'onboarding.type_and_press_enter': 'Type and press Enter',
    'audience_start.start_with': 'Start with one of these',
    'audience_start.or_search': 'Or search for something specific',
    'audience_start.not_quite_you': 'Not quite you?',
    'search.could_not_find': "We couldn't find",
    'search.result_one': 'result',
    'search.result_many': 'results',
    'search.for': 'for',
    'search.nearby_help': "That exact thing isn't in our research yet. Here's what is nearby — and if none of it helps, tell us and we'll go and find it.",
    'search.add_to_list': "That isn't in our research yet. Tell us what you were looking for and we'll add it to the list — we read every one of these.",
    'districts.intel_badge': 'DISTRICT INTELLIGENCE',
    'districts.index_title': 'Know Your District. Build with Confidence.',
    'districts.index_subtitle': "Deep-dive profiles on population, industries, schemes, opportunities, and skills demand — built for Bharat's builders.",
    'districts.hero_title': 'Discover Where Opportunities Exist',
    'districts.hero_desc': 'Start with where you already are. Every district here shows the industries around it, the businesses people start there, where to learn the skills, and which government schemes apply.',
    // Navigation
    'nav.discover': 'Discover',
    'nav.districts': 'Districts',
    'nav.district': 'Districts',
    'nav.readiness': 'Industrial Readiness',
    'nav.industrial-readiness': 'Industrial Readiness',
    'nav.industrial_readiness': 'Industrial Readiness',
    'nav.manufacturing': 'Manufacturing',
    'nav.scale': 'Scale',
    'nav.network': 'Network',
    'nav.ai': 'AI',
    'nav.home': 'Home',
    'nav.about': 'About',
    'nav.ideas': 'Idea Library',
    'nav.idea-library': 'Idea Library',
    'nav.idea_library': 'Idea Library',
    'nav.research': 'Research',
    'nav.opportunity-radar': 'Opportunity Radar',
    'nav.opportunity_radar': 'Opportunity Radar',
    'nav.collaborators': 'Collaborators',
    'nav.explore': 'Explore',
    'nav.privacy': 'Privacy',
    'nav.terms': 'Terms',
    'nav.signin': 'Sign in',
    'nav.join': 'Join ValueWeave →',
    'nav.join_short': 'Join',
    'nav.join_full': 'Join ValueWeave',
    'nav.join_arrow': 'Join ValueWeave →',
    'nav.feed': 'Feed',
    'nav.post': 'Post',
    'nav.inbox': 'Inbox',
    'nav.profile': 'Profile',
    'nav.me': 'Me',
    'nav.signout': 'Sign out',
    'nav.my_profile': 'My Profile',
    'nav.connections': 'Connections',
    'nav.all_knowledge': 'All knowledge',
    'nav.back_to_home': 'Back to home',
    'nav.back_home': 'Back home',

    // Search
    'search.hero_label': 'What opportunity are you looking for today?',
    'search.placeholder': 'What do you want to learn, build or earn?',
    'search.no_results': "We couldn't find what you're looking for.",
    'search.try_different': 'Try a different search',
    'search.search_everything': 'Search everything',
    'search.button': 'Search',
    'search.try': 'Try:',
    'search.suggestions': 'Suggestions',
    'search.see_all': 'See everything for',
    'search.understood_as': 'Understood as',
    'search.results_for': 'results for',
    'search.result_for': 'result for',
    'search.showing': 'showing',
    'search.of': 'of',
    'search.clear': 'Clear',
    'search.detected_intent': 'Detected intent:',
    'search.learning_training': 'a learning or training search',
    'search.jobs_employment': 'a jobs and employment search',
    'search.service_repair': 'a service or repair search',
    'search.question': 'a question',
    'search.results_outside': 'results outside',
    'search.search_everything_arrow': 'search everything →',
    'search.read': 'Read',
    'search.matched': 'matched',
    'search.no_results_for': "We couldn't find",
    'search.in_scope': 'in',
    'search.not_in_research': "That exact thing isn't in our research yet. Here's what is nearby — and if none of it helps, tell us and we'll go and find it.",
    'search.not_in_research_empty': "That isn't in our research yet. Tell us what you were looking for and we'll add it to the list — we read every one of these.",
    'search.did_you_mean': 'Did you mean',
    'search.related': 'Related',
    'search.try_searching': 'Try searching',
    'search.request_topic_empty': 'Should we research “{query}”?',
    'search.request_topic_thin': 'Want more on “{query}”?',
    'search.ask_prompt': 'Ask for it and we will look into it. This is how most of what is on ValueWeave got here.',
    'search.coming_soon': 'Coming to search soon:',
    'search.browse_all': 'Or browse everything we have researched →',
    'search.request_topic_btn': 'Request this topic',

    // Knowledge Explorer
    'knowledge.title': 'Knowledge Explorer',
    'knowledge.explore_chip': 'Explore',
    'knowledge.search_results_chip': 'Search results',
    'knowledge.hero_heading': 'What would you like to explore?',
    'knowledge.hero_subheading': 'Districts to build in, businesses you could start, skills worth learning, government schemes you may qualify for and crops that grow well here — across Telangana and Andhra Pradesh. Everything here was checked against an official public source.',
    'knowledge.search_label': 'Search everything we have researched',
    'knowledge.search_placeholder': 'A district, a skill, a scheme, a business idea…',
    'knowledge.clear': 'Clear',
    'knowledge.all_knowledge': '← All knowledge',
    'knowledge.to_explore': 'to explore',
    'knowledge.written_profiles': 'written profiles',
    'knowledge.results': 'results',
    'knowledge.result': 'result',
    'knowledge.thin_summary': 'That is all we have researched on this so far. Here is what is nearby.',

    // Home & Audiences / Goals
    'home.bharat_edition': 'Now Open · Bharat Edition',
    'home.google_auth': "Researched from official sources",
    'home.mobile_first': 'Mobile-first',
    'home.free_to_join': "Free to read — no sign-up",
    'home.welcome_back': 'Welcome back',
    'home.welcome_context_prefix': 'You were here as a',
    'home.welcome_context_suffix': 'so we nudge matching results up. Nothing is hidden.',
    'home.popular_goals': 'Popular goals',
    'home.tell_us_who': 'Or tell us who you are',
    'home.who_are_you': 'Who are you now?',
    'home.change': 'Change',
    'home.forget_me': 'Forget me',
    'home.pickup_left': 'Pick up where you left off →',
    'home.cta_discover': 'Discover Yourself',
    'home.cta_ideas': 'Explore Ideas',
    'home.cta_network': "Take the Assessment",

    // Audiences
    'audience.student': 'Student',
    'audience.job-seeker': 'Job Seeker',
    'audience.entrepreneur': 'Entrepreneur',
    'audience.farmer': 'Farmer',
    'audience.skilled-worker': 'Skilled Worker',
    'audience.business-owner': 'Business Owner',

    // Goals
    'goal.looking_for_a_job': 'Looking for a job',
    'goal.start_a_business': 'Start a business',
    'goal.learn_a_skill': 'Learn a skill',
    'goal.government_schemes': 'Government schemes',
    'goal.agriculture': 'Agriculture',
    'goal.ai_careers': 'AI careers',
    'goal.manufacturing': 'Manufacturing',
    'goal.my_district': 'My district',
    'goal.explore_everything': 'Explore everything',

    // Why We Built This & Gaps
    'home.why_chip': 'WHY WE BUILT THIS',
    'home.why_title_1': 'Skill is not the problem.',
    'home.why_title_2': 'Knowing where to take it is.',
    'home.why_desc': 'Plenty of people can do the work. Far fewer know which scheme applies to them, who is hiring nearby, or what it costs to start on their own.',
    'home.why_summary': 'So we researched it and put it in one place: what to learn, what to start, which schemes apply, and who is nearby.',
    'home.gap_1_title': 'Talent without visibility',
    'home.gap_1_desc': 'An electrician in Warangal, a coder in Vizag, a baker in Guntur. Good at the work, unknown to the people who would hire or partner with them.',
    'home.gap_2_title': "Ideas without a plan",
    'home.gap_2_desc': "You can have a good idea and still not know what it costs, which skills it needs or which scheme supports it.",
    'home.gap_3_title': 'Trust without proof',
    'home.gap_3_desc': 'Job sites reward job titles. Freelance sites reward the lowest bid. Neither shows you what someone can actually do.',

    // Discover Yourself Section
    'home.discover_chip': 'FREE ASSESSMENT',
    'home.discover_heading_1': 'Not sure what suits you?',
    'home.discover_heading_2': 'Answer a few questions.',
    'home.discover_desc': 'Seven minutes, free. Tell us your district, what you are interested in and what you could invest, and we will suggest business ideas that fit.',
    'home.discover_bullet_1': 'Which kind of work suits you — building, leading, selling or planning',
    'home.discover_bullet_2': 'Business ideas that suit your district',
    'home.discover_bullet_3': 'Only ideas you could actually afford, from ₹30,000 upwards',
    'home.discover_bullet_4': "The skills, schemes and research to start with",
    'home.take_assessment': 'Take the free assessment →',

    // Archetypes
    'archetype.innovator': 'Innovator',
    'archetype.innovator_desc': 'Product & Strategy Lead — spots opportunities others miss.',
    'archetype.leader': 'Leader',
    'archetype.leader_desc': 'CEO / Managing Director — sets direction and owns outcomes.',
    'archetype.builder': 'Builder',
    'archetype.builder_desc': 'Operations & Delivery Lead — makes things actually run.',
    'archetype.influencer': 'Influencer',
    'archetype.influencer_desc': 'Marketing & Sales Lead — tells the story, builds the brand.',

    // Built for India's Builders
    'home.fits_chip': 'WHATEVER YOU DO',
    'home.fits_title_1': 'Whatever you already do,',
    'home.fits_title_2': 'it fits here.',
    'sector.ai_tech': 'AI & Tech',
    'sector.local_biz': 'Local Biz',
    'sector.ev_tech': 'EV Tech',
    'sector.drone': 'Drone',
    'sector.agriculture': 'Agriculture',
    'sector.student': 'Student',
    'sector.trades': 'Trades',
    'sector.digital': 'Digital',
    'home.explore_opps': "Explore business ideas →",

    // Final CTA
    'home.ready_chip': 'READY?',
    'home.step_heading_1': 'Take the first step',
    'home.step_heading_2': 'from where you are.',
    'home.step_subheading': "Free to read. No account, no sign-up — just research you can act on.",
    'home.join_sparkle': "Take the assessment ✨",

    // Stats
    'stats.who_is_here': 'Who is here so far',
    'stats.visitors': 'Visitors',
    'stats.assessments': 'Discover Profiles',
    'stats.opportunities': 'Open Opportunities',
    'stats.collaborators': 'Collaborators',
    'stats.districts': 'Districts Covered',
    'stats.launching_soon': "New research is added every month.",

    // How It Works
    'how_it_works.chip': 'FIVE STEPS',
    'how_it_works.title': 'How this works',
    'how_it_works.subtitle': 'Five steps from self-discovery to launching your venture.',
    'step.step1_title': 'Discover Yourself',
    'step.step1_desc': 'Find your founder archetype and strengths',
    'step.step2_title': 'Get Personalized Ideas',
    'step.step2_desc': 'Business ideas matched to your district and budget',
    'step.step3_title': 'Explore District Opportunities',
    'step.step3_desc': 'Real opportunities in your own district',
    'step.step4_title': "Find Support",
    'step.step4_desc': "Schemes, loans and training near you",
    'step.step5_title': 'Build Your Venture',
    'step.step5_desc': 'Launch your project from your hometown',

    // Journey & Milestones
    'journey.chip': 'STEP BY STEP',
    'journey.title': 'What to do next',
    'journey.subtitle': "From first click to funded venture — here's the roadmap.",
    'milestone.day1_period': 'Day 1',
    'milestone.day1_title': 'Answer a few questions',
    'milestone.day1_desc': 'Answer a few questions and we will suggest ideas that suit you.',
    'milestone.week1_period': 'Week 1',
    'milestone.week1_title': 'Look around',
    'milestone.week1_desc': 'Browse business ideas matched to your district, your budget and what you can do.',
    'milestone.week2_period': 'Week 2',
    'milestone.week2_title': 'Find people nearby',
    'milestone.week2_desc': 'Find people nearby who have the skills you do not.',
    'milestone.month1_period': 'Month 1',
    'milestone.month1_title': "Shape what you are building",
    'milestone.month1_desc': "Pick one idea, check what it needs, and match it to the schemes and training near you.",
    'milestone.month3_period': 'Month 3',
    'milestone.month3_title': 'Grow it',
    'milestone.month3_desc': 'Work out where to sell, what it costs to grow, and who can fund it.',

    // Opportunities & Explore Page
    'opps.chip': 'LIVE NOW',
    'opps.title': 'Featured Opportunities',
    'opps.subtitle': 'Real business opportunities from across Telangana and Andhra Pradesh.',
    'opps.view_all': 'View All Opportunities →',
    'home.research_chip': 'RESEARCH',
    'home.research_title': 'Latest Research Articles',
    'home.research_subtitle': 'Explore practical research, emerging business opportunities, industry insights and ideas that can help you build your future.',
    'home.research_explore_all': 'Explore All Research →',
    'hub.tagline': 'Discover the connections. Unlock the opportunities.',
    'hub.title': 'Discover connections for your next opportunity',
    'hub.subtitle': 'Explore business ideas, government support, skills, research, districts and people that can help turn information into action.',
    'hub.nav_label': 'What ValueWeave connects',
    'hub.research': 'Research Articles',
    'hub.research_desc': 'Practical studies and guides',
    'hub.schemes': 'Government Schemes',
    'hub.schemes_desc': 'Support, subsidies and loans',
    'hub.skills': 'Skills & Training',
    'hub.skills_desc': 'What to learn, and where',
    'hub.ideas': 'Business Ideas',
    'hub.ideas_desc': 'Ideas people actually start',
    'hub.districts': 'Districts',
    'hub.districts_desc': 'What is around you',
    'hub.industries': 'Industries',
    'hub.industries_desc': 'Sectors and who they employ',
    'hub.collaborate': "MSMEs & Small Businesses",
    'hub.collaborate_desc': "Researched small-business models",
    'hub.networks': "Support & Institutions",
    'hub.networks_desc': "Colleges, lenders, training providers",
    'connections.chip': 'HOW IT CONNECTS',
    'connections.title': 'Follow a connection',
    'connections.subtitle': 'Start from a business and see the skills, schemes and industries it is linked to in what we have researched. Every step opens.',
    'connections.note': 'Every link above comes from ValueWeave\'s own research. We show only the connections our research has found.',
    'connections.theme_food': 'Food & farming',
    'connections.theme_energy': 'Clean energy',
    'connections.theme_heritage': 'Traditional crafts',
    'connections.theme_health': 'Healthcare',
    'connections.rel_REQUIRES_SKILL': 'needs the skill',
    'connections.rel_SUPPORTED_BY_SCHEME': 'supported by',
    'connections.rel_PART_OF': 'part of',
    'connections.rel_PROCESSES': 'processes',
    'connections.rel_USES_RAW_MATERIAL': 'uses',
    'connections.rel_USES_MACHINERY': 'works with',
    'connections.rel_SUPPORTED_BY_BANK': 'financed by',
    'connections.rel_SELLS_TO': 'sells to',
    'connections.rel_EXPORTS_TO': 'exports to',
    'connections.rel_RELATED_TO': 'grows in',
    'connections.type_Skill': 'Skill',
    'connections.type_GovernmentScheme': 'Scheme',
    'connections.type_Industry': 'Industry',
    'connections.type_Crop': 'Crop',
    'connections.type_MSME': 'Business',
    'connections.type_BusinessOpportunity': 'Business idea',
    'connections.type_Machinery': 'Equipment',
    'connections.type_RawMaterial': 'Material',
    'connections.type_FinancialInstitution': 'Lender',
    'connections.type_Market': 'Market',
    'connections.type_ExportCountry': 'Export market',
    'connections.type_Soil': 'Soil',
    'connections.type_ClimateZone': 'Climate',
    'footer.network_line': "Everything is connected — research, districts, skills and schemes lead to your next opportunity.",
    'explore.title': 'Explore opportunities',
    'explore.subtitle': 'Browse what builders across Bharat are creating. Sign in to connect or post your own.',
    'explore.search_placeholder': 'Search opportunities…',
    'explore.cat_all': 'All',
    'explore.cat_healthcare': 'Healthcare',
    'explore.cat_education': 'Education',
    'explore.cat_agri': 'Agriculture',
    'explore.cat_technology': 'Technology',
    'explore.cat_manufacturing': 'Manufacturing',
    'explore.cat_local_business': 'Local Business',
    'explore.cat_ev_electronics': 'EV & Electronics',
    'explore.cat_drone': 'Drone',
    'explore.cat_student': 'Student',
    'explore.cat_trades': 'Trades',
    'explore.cat_digital': 'Digital',
    'explore.all_districts': 'All districts',
    'explore.no_opportunities': 'No opportunities yet',
    'explore.no_opps_sub': 'Be among the first builders to post an opportunity for your community.',
    'explore.post_first': 'Join & post the first →',
    'explore.like_what_see': 'Like what you see?',
    'explore.like_what_see_sub': 'Join ValueWeave free to send connection requests, post your own opportunities, and build with other Bharat builders.',

    // Activity
    'activity.chip': 'LIVE ACTIVITY',
    'activity.title': "What's Happening Now",
    'activity.subtitle': 'Anonymous activity from ValueWeave builders across India.',

    // Onboarding / Get Started
    'onboarding.title': 'What are you here to do?',
    'onboarding.student': 'I want to learn a skill',
    'onboarding.entrepreneur': 'I want to start a business',
    'onboarding.job_seeker': "I'm looking for work",
    'onboarding.farmer': "I'm in agriculture",
    'onboarding.corporate': "I'm building a team",
    'onboarding.step_chip': 'STEP 2 OF 3',
    'onboarding.tell_us_title': 'Tell us about you',
    'onboarding.tell_us_sub': 'Two minutes. We use this to suggest skills, schemes and businesses that fit you.',
    'onboarding.name': 'Your name',
    'onboarding.city': 'City',
    'onboarding.skills': 'Skills',
    'onboarding.skills_hint': 'What do you do best? Add 3–6 skills.',
    'onboarding.interests': 'Interests',
    'onboarding.interests_hint': "Domains you're excited about.",
    'onboarding.here_to': "I'm here to…",
    'onboarding.bio': 'Short bio',
    'onboarding.bio_hint': 'One or two sentences about what you build.',
    'onboarding.continue_dashboard': 'Continue to Dashboard →',
    'onboarding.add': 'Add',
    'onboarding.saving': 'Saving…',

    // Get Started
    'getstarted.chip': 'CREATING AN ACCOUNT',
    'getstarted.heading_1': 'What brings you to',
    'getstarted.subheading': 'An account is for working with people — collaborators, teams and posting your own ideas. Pick what fits best.',
    'getstarted.look_around_title': 'Just want to look around?',
    'getstarted.look_around_desc': 'Every skill, scheme, business idea and district is free to read — no account, no sign-in.',
    'getstarted.explore_free': 'Explore without an account →',
    'getstarted.already_member': 'Already a member?',
    'getstarted.signin_link': 'Sign in →',
    'getstarted.continue_google': 'Continue with Google →',
    'getstarted.google_note': "We'll sign you in with Google. No password needed.",
    'getstarted.redirecting': 'Redirecting…',
    'getstarted.selected': '✓ Selected',
    'intent.find_collaborators': 'Find Collaborators',
    'intent.find_collaborators_desc': 'Connect with people who complement your skills',
    'intent.start_business': 'Start a Business',
    'intent.start_business_desc': 'Build a local venture or startup from scratch',
    'intent.local_opportunities': 'Local Opportunities',
    'intent.local_opportunities_desc': 'Discover projects and businesses near you',
    'intent.find_cofounder': 'Find a Co-founder',
    'intent.find_cofounder_desc': 'Meet someone to build your dream with',
    'intent.join_startup': 'Join a Startup Team',
    'intent.join_startup_desc': 'Become part of an existing builder team',
    'intent.offer_skills': 'Offer My Skills',
    'intent.offer_skills_desc': 'Lend your expertise to meaningful projects',
    'intent.explore': 'Just Exploring',
    'intent.explore_desc': "See what's happening across Bharat",
    'intent.hire_collaborators': 'Hire Collaborators',
    'intent.hire_collaborators_desc': 'Bring talent for your existing project',

    // Sign In
    'signin.title': 'Welcome back',
    'signin.subtitle': 'Sign in to your ValueWeave account to access your dashboard, connections, and opportunities.',
    'signin.continue_google': 'Continue with Google',
    'signin.new_to_valueweave': 'New to ValueWeave?',
    'signin.create_profile': 'Create your profile →',
    'signin.checking_session': 'Checking your session…',

    // Audience Start Pages
    'audience_start.start_with_one': 'Start with one of these',
    'audience_start.search_specific': 'Or search for something specific',
    'audience_start.not_quite_you': 'Not quite you?',

    // Idea Library
    'ideas.badge': 'IDEA LIBRARY · BETA',
    'ideas.title': 'Start something real.',
    'ideas.subtitle': 'A growing library of practical, Bharat-grounded business ideas. Pick one that fits your district, skills, and budget — then post it as an opportunity and find collaborators.',
    'ideas.search_placeholder': 'Search ideas by title, skill, or tag…',
    'ideas.all_types': 'All types',
    'ideas.all_sectors': 'All sectors',
    'ideas.all_districts': 'All districts',
    'ideas.more_filters': 'More filters',
    'ideas.fewer_filters': 'Fewer filters',
    'ideas.invest_needed': 'Investment needed',
    'ideas.any_budget': 'Any budget',
    'ideas.tags': 'Tags',
    'ideas.all_tags': 'All tags',
    'ideas.beginner_friendly': 'Beginner friendly only',
    'ideas.sort': 'Sort',
    'ideas.sort_recommended': 'Recommended',
    'ideas.sort_invest_asc': 'Lowest investment',
    'ideas.sort_invest_desc': 'Highest investment',
    'ideas.sort_revenue_desc': 'Highest revenue',
    'ideas.sort_az': 'A–Z',
    'ideas.clear_all': 'Clear all',
    'ideas.no_match': 'No ideas match those filters',
    'ideas.no_match_sub': 'Try clearing a filter or widening your budget range.',
    'ideas.have_idea': "Have an idea that's not listed?",
    'ideas.have_idea_sub': 'Post it as an opportunity — other builders in your district can find and collaborate on it.',
    'ideas.post_cta': "Take the assessment →",
    'ideas.remote_possible': 'Remote possible',

    // Collaborators
    'collab.badge': 'COLLABORATOR MARKETPLACE',
    'collab.title': 'Find Your Co-Builder',
    'collab.subtitle': 'Builders, innovators, and operators across Telangana and Andhra Pradesh — profiled by the Discover Yourself assessment.',
    'collab.all_sectors': 'All sectors',
    'collab.be_first': 'Be the first collaborator in your district',
    'collab.be_first_sub': 'Take the 7-minute Discover Yourself assessment to create your collaborator profile — archetype, founder role, sectors, and budget — and get matched with opportunities.',
    'collab.take_assessment': 'Take the assessment',
    'collab.want_appear': 'Want to appear here?',
    'collab.want_appear_sub': 'Complete the assessment and publish your collaborator profile — opportunities and co-founders will find you.',
    'collab.browse_opps': 'Browse opportunities',

    // Districts
    'districts.badge': 'DISTRICT INTELLIGENCE',
    'districts.title': 'Know Your District. Build with Confidence.',
    'districts.subtitle': 'Deep-dive profiles on population, industries, schemes, opportunities, and skills demand — built for Bharat’s builders.',
    'districts.view_profile': 'View Profile →',
    'districts.open_module': 'Open district module →',
    'districts.every_researched': 'Every researched district',
    'districts.every_researched_sub': 'Population, area, literacy and headquarters for every district, plus the industries, businesses and schemes connected to each one.',

    // Common buttons
    'btn.next': 'Next →',
    'btn.back': '← Back',
    'btn.submit': 'Submit',
    'btn.close': 'Close',
    'btn.learn_more': 'Learn more',
    'btn.explore': 'Explore',
    'btn.view': 'View',
    'btn.get_started': 'Get Started',
    'btn.read': 'Read',


    // Common UI
    'ui.menu': 'Menu',
    'ui.close_menu': 'Close menu',
    'ui.open_menu': 'Open menu',
    'ui.loading': 'Loading...',
    'ui.error': 'Something went wrong',
    'ui.try_again': 'Try again',
    'ui.back_to_home': 'Back to home',
    'ui.back_home': 'Back home',

    // Footer
    'footer.founded_by': 'Founded by Ravi Kumar Banoth',
    'footer.built_in_bharat': 'Built in Bharat.',
    'footer.contact': 'Contact',
    'footer.follow_title': 'Follow ValueWeave',
    'footer.follow_sub': "Follow the journey of Bharat's next builders.",

    // Founder / Attribution
    'founder.title': 'Founder, ValueWeave',
    'founder.founder': 'Founder',
    'founder.founded_by': 'Founded by Ravi Kumar Banoth',
    'about.founder_name': 'Ravi Kumar Banoth',
    'about.founder_title': 'Founder, ValueWeave',
    'about.founder_bio': 'ValueWeave was founded by Ravi Kumar Banoth with a vision to make information about careers, skills, businesses, government schemes, industries and local opportunities easier to discover and act upon.',
  },
};

/** No-op kept for existing callers: the document language is always English. */
export function restoreLanguagePreference() {}
