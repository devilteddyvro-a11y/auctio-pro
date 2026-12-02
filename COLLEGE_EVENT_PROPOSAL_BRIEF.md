# IPL Mega Auction Simulation — Platform Brief & College Event Context

> **How to use this file with ChatGPT:**  
> Upload or paste this entire `.md` file into ChatGPT along with a prompt like:  
> *"Using this project brief, write a formal college event proposal letter and event plan addressed to my faculty tutor `[Tutor Name]` in the `[Department Name]` department at `[College Name]` to request permission to conduct an inter-student IPL Mega Auction Strategy Event on `[Proposed Date]`."*

---

## 1. Project & Platform Overview
- **Platform Name:** IPL 2027 Mega Auction Platform (*Auction Pro*)
- **Developed By:** Student Creators (`@teamunnamed_`)
- **Platform Type:** Real-time, browser-based multiplayer auction simulation & strategy web application (no app installation required; works on phones, tablets, and laptops).
- **Core Purpose:** Digitizes the entire Indian Premier League (IPL) Mega Auction into an automated, rule-enforced, cheat-proof, and interactive multiplayer competition suitable for college technical/non-technical fests, management clubs, and department events.

---

## 2. Why Conduct This Event at College? (Academic & Skill Outcomes)
Unlike casual quizzes or manual paper-based mock auctions (which suffer from calculation errors, bias, and long delays), this student-built software turns the auction into a structured **strategy, finance, and analytics simulation**:
1. **Budgeting & Resource Allocation:** Every team manages a strict **₹125.00 Crore** virtual purse, balancing marquee signings against squad depth and mandatory minimum-player reserves.
2. **Game Theory & Real-Time Decision Making:** Teams make split-second valuation choices under strict **10-second / 15-second** server-enforced timers, anticipate rival needs, and deploy **Right to Match (RTM)** cards strategically.
3. **Negotiation & Communication:** A timed **5-minute Pre-Auction Trade Window** and live inter-franchise chat encourage diplomacy, bilateral trade proposals, and cash-plus-player deals.
4. **Teamwork & Role Balancing:** Student groups (2–4 members per franchise) must collaborate as analysts, CFOs, and head coaches to meet real IPL constraints (minimum 18 players, maximum 25 players, maximum 8 overseas players, balanced batting/bowling/wicketkeeping roles).
5. **In-House Student Engineering Showcase:** Demonstrates practical full-stack software engineering (real-time WebSockets, automated state machines, transactional databases, and responsive UI) built by students of the institution.

---

## 3. Complete End-to-End Event Workflow

The application manages the entire event lifecycle across **5 structured stages**:

### Stage 1: Room Creation, Team Allocation & Spectator Onboarding
- The Event Host creates a private auction room in one click and receives a unique **Room Code** (e.g., `IPL4821`) and shareable **Invite Link**.
- **Option A — Join as Participant (Up to 10 Franchises):** Competing teams join the lobby and claim one of the 10 official IPL franchises (*CSK, MI, RCB, KKR, SRH, GT, RR, PBKS, DC, LSG*).
- **Option B — Join as Spectator (Audience, Faculty & Judges):** Non-participants and hall screens join using the **same room link** in strictly read-only **Spectator Mode** before the auction begins. Once the live auction starts, new spectator entry automatically locks to keep the session controlled, while admitted spectators can reconnect seamlessly if their network drops.

### Stage 2: Pre-Auction Trade Window (5 Minutes)
- Each franchise starts with its authentic **25-player roster** (250 squad players + 40 new pool candidates = **290+ players** in database).
- Franchises can propose, accept, or reject player swaps and cash-adjusted trades with other teams under a synchronized 5-minute server timer (or advance early via Host control).

### Stage 3: Strategic Player Retentions
- Each team selects up to **6 players** to retain (**max 5 capped**, **max 1 uncapped**).
- Retaining fewer players preserves more auction purse and grants **Right to Match (RTM)** cards for the live auction.
- All released players automatically enter the Live Mega Auction Pool.

### Stage 4: Live Automated Mega Auction (Predefined IPL Sets)
- **Automated AI Auctioneer Bot:** Eliminates human auctioneer bias and manual bookkeeping. Announces players (with optional Web Speech voice synthesis) and enforces every rule automatically.
- **Official IPL Set Structure (10 Sequential Sets):**
  - *Set 1:* Marquee Players
  - *Set 2:* Capped Batters
  - *Set 3:* Capped All-Rounders
  - *Set 4:* Capped Wicketkeepers
  - *Set 5:* Capped Fast Bowlers
  - *Set 6:* Capped Spinners
  - *Set 7–9:* Uncapped Batters, All-Rounders, Bowlers & Keepers
  - *Set 10:* Accelerated Pool
- **Fast, Zero-Delay Progression:**
  - **10-second opening clock:** If no team bids within 10 seconds, the player immediately goes **Unsold** and the next player appears with zero artificial waiting time.
  - **15-second bidding clock:** Once bidding opens, each counter-bid resets the clock to 15 seconds using official IPL bid increments (`+₹0.10 Cr` up to `+₹0.50 Cr`).
  - **Right to Match (RTM):** Eligible former franchises get a 10-second prompt to match the winning bid.
- **Automatic Rule Validation:** The server blocks invalid bids in real time if a team exceeds its purse, hits the **8-overseas limit**, reaches the **25-player cap**, or violates the **mandatory reserve purse** needed to complete a minimum 18-player squad (`₹0.30 Cr` per remaining slot).
- **Majority-Vote Time Control:** Franchise owners can vote via an **End Bidding** button; if a strict majority agrees, the auction concludes cleanly on schedule to fit fixed college event time slots.

### Stage 5: Final Playing 17 Showcase, Drag-and-Drop Batting Order & Judging Board
- Teams that successfully build a valid squad of **18+ players** unlock the **Squad Builder** (teams under 18 are automatically flagged ineligible).
- Each eligible franchise submits:
  - **Playing XI (11 Starters)** arranged in exact **#1 to #11 Batting Order via interactive Drag-and-Drop** (plus designated **Captain (C)** and **Wicketkeeper (WK)**)
  - **4 Impact Players**
  - **2 Substitutes**
- All 10 franchises' final lineups and batting orders are displayed side-by-side on the **Official Final Roster Board** (2x5 grid), making it effortless for faculty judges or an evaluation panel to score and crown the winning team.

---

## 4. Dedicated Spectator & Projector Broadcast Experience (All 5 Phases)
To make the event engaging for an entire classroom, seminar hall, or auditorium, **Spectator Mode** follows every stage automatically in real time:
- **Lobby & Trade Window Broadcast:** Spectators see franchises claimed live, then watch every Pre-Auction Trade proposal (**Sender → Receiver**, offered/requested players, cash adjustments, and real-time `PENDING` / `ACCEPTED` / `REJECTED` status).
- **Retention Phase Broadcast:** Live tracker of which franchises have locked their retentions, showing retained stars, released counts, contract deductions, and remaining auction purses.
- **Live Player Stage & Bidding Feed:** Player avatar, role, nationality/overseas badge, base price, set number, live hammer countdown, current highest bidder, and real-time bid stream.
- **10-Franchise Purse, Squad & Player Sets Tracker:** Live remaining purse, squad count, overseas count, clickable **Squad Inspector**, and expandable 10-set IPL pool viewer.
- **Final Lineups & Chronological Activity Feed:** Automatic transition to the Final 10-Team Batting Order Board at auction end, plus a timestamped audit trail of trades, retentions, bids, and sales.
- **Strict Security:** Backend WebSocket authorization blocks spectators from placing bids, claiming teams, trading, or voting.

---

## 5. Technical Stack & Reliability
- **Frontend:** React 18, Vite, Tailwind CSS (responsive dark broadcast UI with confetti & optional voice announcements).
- **Backend:** Node.js, Express, Socket.io (bi-directional WebSockets with automatic session reconnection and background state synchronization).
- **Database:** SQLite (`better-sqlite3` with WAL mode and ACID transactions so zero data is lost even on page refresh).
- **Deployment:** Live cloud-hosted web URL — participants simply open the link in Chrome/Safari on their own smartphones or laptops.

---

## 6. Logistics & Venue Requirements for the College Event
 Conducting this event requires **zero financial expenditure on props or printing**:
- **Venue:** 1 Classroom / Seminar Hall (capacity for 10 competing teams of 2–4 students = **20 to 40 participants**, plus audience/spectators).
- **Equipment Needed:**
  1. **1 Projector / Smart Board** (connected to the Host/Spectator screen for live hall broadcast).
  2. **Standard Wi-Fi or Mobile Internet** (participants use their own smartphones or laptops).
  3. **1 Event Coordinator Laptop** (to create the room and control stage transitions).
- **Suggested Event Duration:** **1.5 to 2.5 Hours**
  - *10 mins:* Briefing & Room Joining (Participants + Hall Projector Spectator View)
  - *5 mins:* Pre-Auction Trade Window
  - *10 mins:* Franchise Retentions
  - *60–90 mins:* Live Mega Auction across Player Sets
  - *15 mins:* Playing XI + Impact Player Selection & Winner Evaluation by Judges/Faculty

---

## 7. Customizable Details (Fill Before Prompting ChatGPT)
- **College / Institution Name:** `[Insert College Name]`
- **Department / Club Name:** `[Insert Department or Club Name]`
- **Tutor / Faculty Coordinator Name:** `[Insert Tutor Name & Designation]`
- **Student Organizers:** `[Insert Your Name(s), Roll No., Year/Section]`
- **Proposed Event Title:** `[e.g., BidWars 2027: Strategic IPL Mega Auction Simulation]`
- **Proposed Date & Time:** `[Insert Date & Time Slot]`
- **Expected Participants:** `[e.g., 10 Teams × 3 Members = 30 Participants + Spectators]`
