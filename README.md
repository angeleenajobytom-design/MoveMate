# MoveMate — Frontend

MoveMate is an AI-powered movement-screening web application that identifies potentially risky movement patterns and provides personalised corrective exercise guidance.

It supports two assessment modes:
- **Live Webcam Assessment** (`/assessment`)
- **Upload Video Assessment** (`/video-assessment`)

## Tech Stack

- **React 19** + **Vite**
- **JavaScript (ESM / JSX)**
- **React Router (`react-router-dom`)**
- **Modular CSS** with design tokens (`src/styles/tokens.css`, `src/styles/global.css`)
- **Lucide React (`lucide-react`)**

## Project Structure

```text
src/
├── components/
│   ├── common/          # Navbar, Footer, AssessmentModeSwitch, StatusBadge, SectionHeader, EmptyState
│   ├── home/            # HeroSection, HowItWorksSection
│   ├── exercises/       # ExerciseCard, ExerciseInstructions
│   ├── assessment/      # CameraFeedPlaceholder, AssessmentControls, AssessmentStatusBar, LiveFeedbackPanel
│   ├── video/           # VideoUploadPanel, VideoAnalysisStatusCard
│   ├── results/         # RepCountCard, JointAngleGrid, ObservationList, IdentifiedIssuesList, RecommendationList
│   └── progress/        # ProgressChartPlaceholder, AssessmentHistoryList
├── context/
│   ├── AssessmentContext.jsx  # Shared React state provider for session & results
│   └── useAssessment.js       # Context consumer hook
├── contracts/
│   └── integrationContracts.js # Shared status enums, upload constraints & JSDoc data shapes
├── data/
│   └── exercises.js     # Static Squat Assessment metadata and instructions
├── services/
│   └── videoAssessmentApi.js  # Video validation, multipart upload + progress, response normalizer
├── pages/
│   ├── HomePage.jsx
│   ├── ExerciseSelectionPage.jsx
│   ├── LiveAssessmentPage.jsx
│   ├── VideoAssessmentPage.jsx
│   ├── ResultsPage.jsx
│   └── ProgressPage.jsx
├── styles/
│   ├── tokens.css       # Dark navy, white, and blue theme tokens
│   └── global.css       # Shared layout, card, button, badge, and grid styles
├── App.jsx              # Route definitions
└── main.jsx             # App entry point
```

## Team Integration Contracts

No fake pose landmarks, movement-analysis scores, or recommendations are generated in the frontend. Components consume real data via props, `AssessmentContext`, or the backend API:

- **Live MediaPipe Pose Detection (`CameraFeedPlaceholder` / `LiveAssessmentPage`)**:
  - Replace directly via `CameraComponent` prop, or attach `videoRef`, `canvasRef`, `overlaySlot`, and `onStreamReady`.
- **Video Upload Backend API (`src/services/videoAssessmentApi.js`)**:
  - Sends `multipart/form-data` (`video`, `exercise`, `exerciseType`) to `POST ${VITE_API_BASE_URL}/api/assessments/video` (configurable via `VITE_API_BASE_URL` or the `endpoint` / `onAnalyzeVideo` props on `VideoAssessmentPage`).
  - Tracks real upload progress (`0–100%`) and normalizes camelCase or snake_case JSON responses (`repCount`, `jointAngles`, `observations`, `identifiedIssues`, `recommendations`, `isIncomplete`, `incompleteReason`).
- **Results & Progress (`ResultsPage`, `ProgressPage`)**:
  - Render `repCount`, `jointAngles[]`, `observations[]`, `identifiedIssues[]`, `recommendations[]`, and `assessments[]`.

## Running the Frontend

```bash
npm install
npm run dev
```

Optional environment variable in `.env` for backend integration:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Available scripts:

- `npm run dev` — Start Vite development server
- `npm run build` — Build production bundle into `dist/`
- `npm run preview` — Preview production build locally
- `npm run lint` — Run ESLint checks
