"""Demo content matching the "Flux Redesign" canvas: used by `manage.py seed_demo`.

Due dates are offsets in days from the day you seed, so "overdue", "today" and "this week" stay true.
`age` is how long ago the card was last edited (sets updated_at), which drives the "3h" / "2d" labels
and the Home page's "Gone quiet" list (14+ days).
"""
from datetime import timedelta

M = timedelta(minutes=1)
H = timedelta(hours=1)
D = timedelta(days=1)


# --- TipTap JSON builders -------------------------------------------------------------------------

def text(value):
    return {"type": "text", "text": value}


def p(value):
    return {"type": "paragraph", "content": [text(value)]} if value else {"type": "paragraph"}


def h(value, level=2):
    return {"type": "heading", "attrs": {"level": level}, "content": [text(value)]}


def ul(*items):
    return {"type": "bulletList", "content": [{"type": "listItem", "content": [p(item)]} for item in items]}


def todo(*items):
    """items: (text, checked) pairs."""
    return {
        "type": "taskList",
        "content": [
            {"type": "taskItem", "attrs": {"checked": checked}, "content": [p(label)]} for label, checked in items
        ],
    }


def link(title):
    """A [[link]] to another demo card by title; seed_demo swaps in the card id once it exists."""
    return {"type": "noteLink", "attrs": {"cardId": None, "label": title, "demoTitle": title}}


def para(*parts):
    """A paragraph mixing text and links: para("Quotes come from ", link("Beta feedback synthesis"), ".")"""
    return {"type": "paragraph", "content": [text(part) if isinstance(part, str) else part for part in parts]}


def quote(value):
    return {"type": "blockquote", "content": [p(value)]}


def doc(*blocks):
    return {"type": "doc", "content": list(blocks)}


def card(title, description="", note=None, due=None, pinned=False, age=1 * H, tags=(), canvas=None):
    """A note card, or a canvas card when `canvas` is given."""
    return {
        "title": title, "description": description, "note": note, "due": due, "pinned": pinned, "age": age,
        "tags": list(tags), "kind": "canvas" if canvas else "note", "canvas": canvas,
    }


# --- Canvas builders (the React Flow doc saved in Card.canvas) ---------------------------------------

def shape(node_id, label, sublabel, x, y, width, height, kind="rect", color="ink", fill=False, dashed=False,
          parent=None):
    data = {"label": label, "sublabel": sublabel, "color": color}
    if fill:
        data["fill"] = True
    if dashed:
        data["dashed"] = True
    node = {"id": node_id, "type": kind, "position": {"x": x, "y": y}, "width": width, "height": height, "data": data}
    if parent:
        node["parentId"] = parent
    return node


def arrow(source, target, sides, label=None, dashed=False):
    """sides: (source handle, target handle), each top, right, bottom or left."""
    data = {"label": label} if label else {}
    if dashed:
        data |= {"dashed": True, "color": "violet"}
    return {
        "id": f"{source}-{target}", "source": source, "target": target,
        "sourceHandle": sides[0], "targetHandle": sides[1], "data": data,
    }


def linked_card(node_id, title, x, y, parent=None):
    """A card on the canvas, by title; seed_demo swaps in the card id once it exists."""
    node = {
        "id": node_id, "type": "card", "position": {"x": x, "y": y}, "width": 240, "height": 64,
        "data": {"cardId": None, "demoTitle": title},
    }
    if parent:
        node["parentId"] = parent
    return node


# Tag colours as in the design: Research blue, Launch purple, Copy green, Design amber.
TAGS = {"Research": "blue", "Launch": "purple", "Copy": "green", "Design": "amber"}


# --- Notes ------------------------------------------------------------------------------------------

# The canvas card's own note, opened with Notes on the canvas page.
SYSTEM_ARCHITECTURE_NOTE = doc(
    h("Why this sketch"),
    para("How a card save travels from the editor to search. Keep it in step with ",
         link("Release notes v2.0"), " so the release notes describe what actually ships."),
    h("Decisions"),
    ul(
        "The backend is the single source of truth: the React app never works out positions.",
        "Redis is the Celery broker only, not a cache.",
        "Embeddings are queued after commit, so a broker outage never fails a save.",
        "AI providers sit behind one interface; switching is a setting, not a code change.",
    ),
    h("Open questions"),
    todo(
        ("Document the SSE event format for the chat stream", True),
        ("Give embedding its own queue so plans don't wait behind it", False),
        ("Measure HNSW recall at 10k cards", False),
    ),
)

# The "Canvas card — whiteboard" board: how a card save travels through the stack.
# Shapes sit inside the "Request flow" frame, so their positions are relative to it.
F = "request-flow"
SYSTEM_ARCHITECTURE = {
    "version": 1,
    "nodes": [
        {"id": F, "type": "frame", "position": {"x": 0, "y": 0}, "width": 1080, "height": 560,
         "data": {"label": "Request flow"}},
        {"id": "embed-note", "type": "sticky", "position": {"x": 40, "y": 48}, "width": 190, "parentId": F,
         "data": {"label": "Skip re-embedding when the text hash and model haven't changed."}},
        shape("react", "React app", "Vite · React Query", 40, 240, 180, 64, parent=F),
        shape("django", "Django API", "APIView per endpoint", 320, 240, 180, 64, parent=F),
        shape("service", "CardService", "create · move · delete", 600, 122, 170, 56, parent=F),
        shape("postgres", "PostgreSQL", "pgvector · HNSW", 850, 238, 180, 70, kind="database", color="indigo",
              fill=True, parent=F),
        shape("redis", "Redis", "broker only", 600, 390, 170, 56, color="red", fill=True, parent=F),
        shape("celery", "Celery worker", "embed_card · plans", 850, 412, 180, 64, color="green", fill=True, parent=F),
        shape("ai", "AI provider", "external · pluggable", 320, 426, 180, 60, color="violet", dashed=True, parent=F),
        linked_card("release-notes", "Release notes v2.0", 800, 36, parent=F),
        {"id": "legend", "type": "text", "position": {"x": 40, "y": 510}, "parentId": F,
         "data": {"label": "Solid = sync · dashed = streamed"}},
    ],
    "edges": [
        arrow("react", "django", ("right", "left"), "REST /api/v1"),
        arrow("django", "service", ("right", "left")),
        arrow("service", "postgres", ("right", "top")),
        arrow("service", "redis", ("bottom", "top"), "post_save → enqueue"),
        arrow("redis", "celery", ("right", "left")),
        arrow("celery", "postgres", ("top", "bottom"), "store vector"),
        arrow("django", "ai", ("bottom", "top"), "SSE chat", dashed=True),
    ],
}

LAUNCH_ANNOUNCEMENT = doc(
    h("The angle"),
    para("Lead with the problem people already feel: notes in one app, tasks in another, and nothing that "
         "connects the two. Flux keeps the thinking next to the work. Quotes come from ",
         link("Beta feedback synthesis"), "."),
    ul(
        "Open on the moment of switching apps mid-thought",
        "Show a card turning into a full note in one click",
        "Close with search that understands what you meant",
    ),
    h("Checklist"),
    todo(
        ("Draft three headline options", True),
        ("Pull two quotes from beta feedback", True),
        ("Screenshots in light and dark", False),
        ("Move to Review when the draft is done", False),
    ),
    quote("I stopped keeping a separate notes doc for every project. The card is the doc. — beta tester"),
)

BETA_FEEDBACK = doc(
    p("42 people answered the beta survey. Three themes came up again and again, and they line up with what "
      "we heard in the round 2 interviews."),
    h("1. Speed"),
    p("“It feels instant. I never wait for the board to load.” Speed is the first thing people mention, "
      "before any feature."),
    h("2. Keyboard first"),
    p("Power users want every action on a shortcut. Most requested: move card, set due date, open search."),
    h("3. Search that understands"),
    p("Several testers found old notes by describing them, not by keyword. This belongs on the landing page."),
    h("Next steps"),
    todo(
        ("Tag every response by theme", True),
        ("Pull top quotes for the announcement", True),
        ("Share summary with the team", True),
        ("Turn shortcut requests into cards", False),
        ("Follow up with five power users", False),
    ),
)

PRESS_KIT = doc(
    p("Everything a journalist needs in one zip, linked from the press page."),
    todo(
        ("Logo lockups (SVG + PNG)", True),
        ("Product shots, light and dark", False),
        ("Founder headshots", False),
        ("One-page fact sheet", False),
        ("Boilerplate paragraph", False),
    ),
)

RELEASE_NOTES = doc(
    h("Flux 2.0"),
    para("The full story is in ", link("Write launch announcement"), "; keep these notes short."),
    ul(
        "Semantic search: find cards by what they mean",
        "Ask AI: an assistant that can read and change your boards",
        "Plan my week: picks the cards that matter and spreads them over the week",
        "Faster drag and drop",
    ),
    todo(
        ("Feature list", True), ("Screenshots", True), ("Upgrade notes", True),
        ("Known issues", True), ("Review with support", True), ("Schedule the post", True),
    ),
)

DEMO_VIDEO = doc(
    p("Final cut is 1:42. Captions added."),
    todo(("Script", True), ("Record", True), ("Edit", True), ("Captions", True)),
)

ONBOARDING_EMAILS = doc(
    h("Sequence"),
    ul(
        "Day 0 — welcome, one tip: press ⌘K",
        "Day 2 — make your first board from a template",
        "Day 5 — invite them to try search by meaning",
    ),
    p("Keep each email under 120 words. One link per email."),
)

COMPETITOR_PRICING = doc(
    p("Compare tiers across the three closest tools and note where we undercut."),
    todo(("Collect current pricing pages", False), ("Build comparison table", False), ("Write recommendation", False)),
)

ANALYTICS_SPEC = doc(
    h("Activation"),
    p("Activation = first card with a note within 24 hours of sign-up."),
    h("Charts"),
    ul("Daily activations", "Cards created per active user", "Search queries per day, keyword vs meaning"),
)

INTERVIEWS_ROUND_2 = doc(
    p("Eight interviews, 30 minutes each. Recruited from the waitlist."),
    quote("It feels instant. I never wait for the board to load."),
    quote("I search for the vibe of a note, not the exact words."),
    h("Patterns"),
    ul(
        "Everyone keeps a separate notes app next to their task tool",
        "Keyboard users hate reaching for the mouse to set dates",
        "Dark mode is a must, not a nice-to-have",
    ),
)

PERFORMANCE_BUDGET = doc(
    h("Targets"),
    ul("Board open under 200ms on a cold cache", "Drag at 60fps with 200 cards", "Search results under 300ms"),
    todo(("Measure current board load", True), ("Profile drag on a large board", False), ("Add a perf check to CI", False)),
)

WEEKLY_PLAN = doc(
    h("This week"),
    ul(
        "Mon — choose the launch date, record the demo",
        "Wed — release notes",
        "Thu — finish the launch announcement before the newsletter",
        "Fri — pick a landing page direction",
    ),
    para("Thu: finish ", link("Write launch announcement"), " before the newsletter."),
    h("Next week"),
    ul("Press kit", "Onboarding emails", "Hiring: second-round interviews"),
)

PRAGMATIC_PROGRAMMER = doc(
    h("Notes"),
    ul("Tracer bullets: build a thin end-to-end slice first", "Don't live with broken windows", "DRY is about knowledge, not code"),
    todo(("Chapters 1–3", True), ("Chapters 4–6", True), ("Chapters 7–9", False)),
)

LISBON_PACKING = doc(
    todo(
        ("Passport", False), ("Adapters", True), ("Walking shoes", True),
        ("Rain jacket", False), ("Camera + charger", False),
    ),
)

LISBON_FOOD = doc(
    p("Places people keep recommending."),
    ul("Pastéis de nata at the old bakery near the monastery", "Seafood in Cais do Sodré", "Sunset from a miradouro"),
)

CONFIG_PARSER = doc(
    p("Parse the dotfiles manifest: TOML first, YAML later."),
    todo(("Pick a parser library", True), ("Error messages with line numbers", False), ("Tests for nested tables", False)),
)


# --- Workspaces and boards --------------------------------------------------------------------------
# Each board: title, description, [(column title, [cards])]

WORKSPACES = [
    {
        "title": "Studio",
        "color": "blue",
        "boards": [
            {
                "title": "Product Launch",
                "description": "Everything we need to ship v2 — copy, research, and release tasks.",
                "columns": [
                    ("To do", [
                        card("Competitor pricing review", "Compare tiers across the three closest tools.",
                             COMPETITOR_PRICING, due=-2, age=3 * H, tags=['Research']),
                        card("Press kit assets", "Logo lockups, product shots in light and dark, founder headshots.",
                             PRESS_KIT, due=4, age=1 * D, tags=['Design']),
                        card("Onboarding email sequence", "", ONBOARDING_EMAILS, age=2 * D, tags=['Copy']),
                        card("Pricing page FAQ", age=4 * D),
                    ]),
                    ("In progress", [
                        card("Write launch announcement", "Blog post + newsletter, ~600 words",
                             LAUNCH_ANNOUNCEMENT, due=0, pinned=True, age=12 * M, tags=['Copy', 'Launch']),
                        card("Beta feedback synthesis", "", BETA_FEEDBACK, due=1, pinned=True, age=1 * H, tags=['Research']),
                        card("Landing page hero", "Two directions in review — calm product shot vs. animated board.",
                             due=3, age=5 * H, tags=['Design']),
                        card("System architecture v2", "How a card save travels through the stack.",
                             SYSTEM_ARCHITECTURE_NOTE, age=2 * H, canvas=SYSTEM_ARCHITECTURE),
                    ]),
                    ("Review", [
                        card("Release notes v2.0", "", RELEASE_NOTES, age=30 * M, tags=['Launch']),
                        card("Analytics dashboard spec", "", ANALYTICS_SPEC, due=6, age=1 * D, tags=['Research']),
                    ]),
                    ("Done", [
                        card("Choose launch date", "Tuesday, after the newsletter goes out.", age=3 * D, tags=['Launch']),
                        card("Record demo video", "", DEMO_VIDEO, age=4 * D, tags=['Design']),
                        card("Set up waitlist", age=7 * D),
                    ]),
                ],
            },
            {
                "title": "Brand Refresh",
                "description": "New logo, colours and type for the v2 launch.",
                "columns": [
                    ("To do", [
                        card("Landing page copy", "Rewrite the hero and the three feature blocks.", due=5, age=6 * H, tags=['Copy']),
                        card("Social preview images", age=2 * D),
                    ]),
                    ("In progress", [
                        card("Colour palette", "Warm greys, one indigo accent. Check contrast in dark mode.", age=2 * H, tags=['Design']),
                        card("Typography pairing", "Inter for UI; test a serif for marketing headlines.", age=1 * D, tags=['Design']),
                    ]),
                    ("Review", [card("Colour tokens v2", "Light and dark values for every token.", due=4, age=3 * H, tags=['Design'])]),
                    ("Done", [
                        card("Logo exploration", "The wave mark won.", age=5 * D),
                        card("Mood board", age=8 * D),
                        card("Brand audit", "What we keep, what we drop.", age=12 * D),
                    ]),
                ],
            },
            {
                "title": "Hiring Pipeline",
                "description": "Open roles and where each search stands.",
                "columns": [
                    ("Sourcing", [
                        card("Product designer", "Portfolio review with the team on Friday.", due=4, age=1 * D),
                    ]),
                    ("Interviewing", [
                        card("Senior frontend engineer", "Second-round take-home review.",
                             doc(todo(("Write the take-home", True), ("Book reviewers", True), ("Debrief", False))),
                             due=2, age=4 * H),
                    ]),
                    ("Offer", []),
                ],
            },
        ],
    },
    {
        "title": "Research",
        "color": "green",
        "boards": [
            {
                "title": "User Research",
                "description": "Interviews, surveys and what we learned.",
                "columns": [
                    ("Planned", [card("Round 3 interviews", "Focus on teams, not solo users.", due=10, age=2 * D, tags=['Research'])]),
                    ("Done", [card("Interview notes — round 2", "", INTERVIEWS_ROUND_2, age=3 * D, tags=['Research'])]),
                ],
            },
            {
                "title": "Performance",
                "description": "Keeping Flux fast.",
                "columns": [
                    ("To do", [card("Performance budget", "", PERFORMANCE_BUDGET, age=6 * D)]),
                    ("Doing", [card("Lazy-load the editor", "TipTap is the biggest chunk in the bundle.", age=2 * D)]),
                ],
            },
            {
                "title": "Usability Tests",
                "description": "Five-person tests on each new flow.",
                "columns": [
                    ("Planned", [card("Test the quick capture flow", age=5 * D)]),
                    ("In progress", [card("Search by meaning — round 1", "Three of five sessions done.", age=5 * D)]),
                    ("Done", [
                        card("Onboarding test", "Two people missed the \u2318K hint.", age=9 * D),
                        card("Board drag test", age=11 * D),
                        card("Dark mode test", age=13 * D),
                    ]),
                ],
            },
            {
                "title": "Market Sizing",
                "description": "Who needs notes and tasks in one place.",
                "columns": [
                    ("To do", [card("Count small agencies", age=8 * D), card("Freelancer survey", age=9 * D)]),
                    ("In progress", [card("Pricing sensitivity", "Van Westendorp on the waitlist.", age=7 * D)]),
                    ("Done", [card("Top-down estimate", age=10 * D)]),
                ],
            },
            {
                "title": "Competitor Watch",
                "description": "What the closest tools ship, monthly.",
                "columns": [
                    ("To do", [card("November changelog review", age=15 * D), card("Pricing page snapshots", age=16 * D)]),
                    ("Done", [card("October changelog review", age=30 * D)]),
                ],
            },
        ],
    },
    {
        "title": "Home & Life",
        "color": "amber",
        "boards": [
            {
                "title": "Trip to Lisbon",
                "description": "Bookings, packing, places to eat.",
                "columns": [
                    ("To do", [
                        card("Book Lisbon hotel", "Somewhere walkable to Alfama.", due=0, age=1 * D),
                        card("Renew passport", "Expires before the trip.", age=16 * D),
                        card("Packing list", "", LISBON_PACKING, age=2 * D),
                    ]),
                    ("Ideas", [card("Places to eat", "", LISBON_FOOD, age=1 * timedelta(weeks=1))]),
                    ("Booked", [card("Flights", "Arrive Thursday morning.", age=2 * timedelta(weeks=1))]),
                ],
            },
            {
                "title": "Home Renovation",
                "description": "Small fixes and bigger plans.",
                "columns": [
                    ("To do", [card("Fix the balcony door", age=9 * D), card("Plant herbs", age=3 * D)]),
                    ("Done", [card("Book the boiler service", age=12 * D)]),
                ],
            },
        ],
    },
]

PERSONAL_BOARDS = [
    {
        "title": "Weekly Planning",
        "description": "This week, next week, someday.",
        "columns": [
            ("This week", [card("Plan next week", "", WEEKLY_PLAN, due=4, age=1 * H)]),
            ("Next week", [card("Quarterly goals draft", "Three outcomes, no more.", age=2 * D)]),
            ("Someday", [card("Learn Portuguese basics", age=10 * D)]),
        ],
    },
    {
        "title": "Reading List",
        "description": "Books and long reads, with notes.",
        "columns": [
            ("Reading", [
                card("The Pragmatic Programmer", "", PRAGMATIC_PROGRAMMER, age=1 * D),
                card("Deep Work — part 2", "Rules 3 and 4.", age=3 * D),
            ]),
            ("Up next", [card("Shape Up", age=5 * D), card("Designing Data-Intensive Applications", age=8 * D)]),
            ("Finished", [card("A Philosophy of Software Design", "Deep modules, shallow interfaces.", age=20 * D)]),
        ],
    },
    {
        "title": "Side Project",
        "description": "A small CLI for tidying dotfiles.",
        "columns": [
            ("To do", [
                card("Config file parser", "", CONFIG_PARSER, age=21 * D),
                card("Write the README", age=15 * D),
            ]),
            ("Doing", [card("Symlink planner", "Dry-run first, then apply.", age=3 * timedelta(weeks=1))]),
        ],
    },
]


# --- Standalone notes (cards on no board, under Notes in the sidebar) ---------------------------------
# Titles must not repeat a board card's title: links resolve by title.

def note(title, description="", body=None, pinned=False, age=1 * H, tags=()):
    return {"title": title, "description": description, "note": body, "pinned": pinned, "age": age, "tags": list(tags)}


NOTES = [
    note(
        "Launch week plan",
        "Who does what, Monday to Friday",
        doc(
            p("The week the beta opens. Everything else waits."),
            h("Monday"),
            todo(("Final pass on the announcement", True), ("Freeze the pricing page", False)),
            h("Tuesday"),
            para("Send the press kit (", link("Press kit assets"), ") and go live with ", link("Write launch announcement"), "."),
            h("Rest of the week"),
            ul("Answer every beta reply within a day", "Daily check-in at 10:00, fifteen minutes", "Friday: what we'd do differently"),
        ),
        pinned=True,
        age=40 * M,
        tags=("Launch",),
    ),
    note(
        "Meeting notes — design sync",
        "Colour tokens, hero image, next steps",
        doc(
            p("Attendees: design, frontend, marketing."),
            h("Decisions"),
            ul(
                "Ship the warmer neutral palette; the cool one tested worse on dark mode",
                "Hero keeps the product shot, drops the illustration",
            ),
            para("Follow-up tracked in ", link("Colour tokens v2"), " and ", link("Landing page hero"), "."),
            h("Open questions"),
            ul("Do we need a second accent colour for charts?"),
        ),
        age=3 * H,
        tags=("Design",),
    ),
    note(
        "Ideas inbox",
        "Anything worth a second look",
        doc(
            p("Dump first, sort on Fridays."),
            ul(
                "Keyboard-only mode for the board",
                "Weekly digest email of what moved",
                "Templates for recurring boards (sprint, trip, hiring)",
                "Import from a Markdown folder",
                "Show reading time on long notes",
            ),
        ),
        pinned=True,
        age=1 * D,
    ),
    note(
        "Interview question bank",
        "Frontend and product design loops",
        doc(
            para("Used for ", link("Senior frontend engineer"), " and ", link("Product designer"), "."),
            h("Frontend"),
            ul(
                "Walk me through how you'd debug a slow list render",
                "When would you not reach for global state?",
                "Tell me about an accessibility bug you shipped and fixed",
            ),
            h("Design"),
            ul("Show us a decision you reversed after testing", "How do you hand off edge cases?"),
        ),
        age=2 * D,
    ),
    note(
        "Weekly review",
        "Friday, 20 minutes",
        doc(
            todo(
                ("Empty the ideas inbox", True),
                ("Close or move anything that's gone quiet", True),
                ("Check due dates for next week", False),
                ("Pick the three things that matter", False),
            ),
            quote("If everything is a priority, nothing is."),
        ),
        age=4 * D,
    ),
    note(
        "Lisbon notes",
        "Neighbourhoods, transport, budget",
        doc(
            para("Hotel: see ", link("Book Lisbon hotel"), ". Packing: ", link("Packing list"), "."),
            h("Getting around"),
            ul("Tram 28 early, before the queues", "Viva Viagem card for the metro", "Most of Alfama is on foot"),
            h("Budget"),
            p("About 90 a day for food and transport, hotel separate."),
        ),
        age=6 * D,
    ),
    note(
        "Book notes — Deep Work",
        "Quotes and what to try",
        doc(
            para("Reading progress lives on ", link("Deep Work — part 2"), "."),
            quote("Clarity about what matters provides clarity about what does not."),
            h("Try this month"),
            todo(("Two 90 minute focus blocks a day", False), ("No chat before 11:00", True)),
        ),
        age=9 * D,
        tags=("Research",),
    ),
    note(
        "Scratchpad",
        "",
        doc(p("Wi-Fi for the studio guest network is on the fridge."), p("Renew the domain before March.")),
        age=24 * D,
    ),
]
