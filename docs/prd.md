# Requirements Document

## 1. Application Overview

**Application Name**: Rizqm Motion

**Description**: An AI-powered motion graphic video generator web application that allows users to create videos through text prompts with customizable duration and aspect ratio settings.

## 2. Users and Usage Scenarios

**Target Users**: Content creators, marketers, designers who need to generate motion graphic videos quickly

**Core Usage Scenarios**: Users input text prompts to generate AI motion graphic videos with specified duration and aspect ratio, view and manage their created projects

## 3. Page Structure and Functionality

```
Landing Page (Home)
├── Header
├── Hero Section
└── Projects Display Section

Project Detail Page
├── Header
├── Left Sidebar
│   ├── Chat Tab
│   └── Theme Tab
└── Right Content Area
    ├── Video Display Area
    └── Progress Indicator
```

### 3.1 Header

**Position**: Top of page

**Components**:
- Left side: Logo + app name \"Rizqm Motion\"
- Center: Navigation options (Home, Pricing, Contact Us)
- Right side: User profile icon (if logged in) or \"Get Started\" button (if not logged in)

**Functionality**:
- Logo and app name serve as home link
- Navigation options link to respective pages
- Profile icon provides access to user account
- \"Get Started\" button directs to registration/login

### 3.2 Hero Section

**Components**:
- Heading: Main title describing the application
- Subtitle: Supporting description
- Input prompt area (text area component similar to shadcn Input Group, max 2000 characters)
- Video duration dropdown: options include 5s, 10s, 15s, 20s
- Aspect ratio toggle: options include 16:9 and 9:16
- Send button: positioned on the right side of input area

**Functionality**:
- Users enter text prompts in the text area (limited to 2000 characters)
- Users select desired video duration from dropdown
- Users choose aspect ratio via tab/toggle
- Send button submits the generation request
- Upon successful submission, system creates a Project record and navigates to project detail page

### 3.3 Projects Display Section

**Position**: Below Hero Section

**Display Logic**:
- If user is not logged in: Display other users' created projects
- If user is logged in: Display the user's own created projects

**Functionality**:
- Show project thumbnails or previews
- Display project metadata (creation date, duration, aspect ratio)

### 3.4 Project Detail Page

**Route**: /project/[projectId]

**Layout Structure**:
- Header: Same as landing page header, fixed at top
- Left Sidebar: Contains two tabs (Chat and Theme)
- Right Content Area: Video display and progress indicator

#### 3.4.1 Left Sidebar

**Position**: Left side of page, below Header

**Components**:
- Tab navigation: Chat tab and Theme tab
- Tab content area

**Chat Tab**:
- Message display area: Shows conversation history
- Input textarea: Fixed at bottom of sidebar for sending messages to AI
- Send button: Adjacent to input textarea

**Theme Tab**:
- Placeholder content area for future theme customization features

#### 3.4.2 Right Content Area

**Position**: Right side of page, below Header

**Components**:
- Video Display Area: Shows generated video or placeholder
- Progress Indicator: Step-by-step status display

**Progress Indicator**:
- Displays current generation status with labels such as:
  - \"Generating scenes...\"
  - \"Generating video...\"
  - Other relevant status messages
- Shows step-by-step progress visually

**Note**: This layout implementation uses styling from theme-rules.md. No backend logic is included in this release.

### 3.5 Theme Rules Document

**File Name**: theme-rules.md

**Content Requirements**:
- Complete color theme for Rizqm Motion brand
- UI/UX design rules and guidelines
- Typography specifications
- Spacing and layout standards
- Component styling patterns
- Interaction design principles

**Purpose**: Serve as reference for all future development to maintain design consistency

### 3.6 Remotion Integration

**Package Installation**:
- Install `remotion` npm package in the project
- Install `@remotion/player` npm package in the project

**Environment Variables**:
- Add the following variables to .env file:
  - GEMINI_API_KEY
  - IMAGEKIT_PUBLIC_KEY
  - IMAGEKIT_PRIVATE_KEY
  - IMAGEKIT_URL_ENDPOINT
- Values will be provided during implementation

### 3.7 Inngest Integration

**Package Installation**:
- Install inngest npm package in the project

**Inngest Client Configuration**:
- Create Inngest client configuration file
- Configure client with appropriate settings

**API Route**:
- Create /api/inngest route in Express server (server/index.ts)
- Route serves Inngest functions

**Background Function**:
- Implement \"generate-remote-video\" function as a sequential pipeline with 5 steps

## 4. Business Rules and Logic

### 4.1 User Authentication State

- System detects user login status
- Login status determines Header display (profile icon vs Get Started button)
- Login status determines Projects Display content (own projects vs other users' projects)
- Only logged-in users can submit video generation requests

### 4.2 Video Generation Parameters

- Duration options are fixed: 5s, 10s, 15s, 20s
- Aspect ratio options are fixed: 16:9, 9:16
- All three inputs (prompt text, duration, aspect ratio) are required before submission
- Prompt text is limited to maximum 2000 characters

### 4.3 Project Creation Flow

- When logged-in user clicks send button:
  1. System validates all required inputs
  2. System creates a new Project record in database with unique projectId
  3. System saves prompt, duration, aspectRatio, and status to the Project record
  4. System navigates user to /project/[projectId]

### 4.4 Project Display

- Projects are displayed in reverse chronological order (newest first)
- Each project shows preview and basic metadata

### 4.5 Data Storage

- Backend stores project data using database
- Database schema includes User, Project, and GeneratedVideo models
- Project schema stores: aiPrompt, themeConfig, remotionComposition

### 4.6 Inngest Pipeline: generate-remote-video Function

**Pipeline Structure**: Sequential execution of 5 steps

**Step 1: Retrieve Project Information**
- Query database to retrieve project record by projectId
- Extract user prompt, duration, aspectRatio from project data

**Step 2: Generate AI Video Prompt**
- Call Gemini API with user prompt and duration constraint
- Enforce duration range: 5-20 seconds
- Request scene-by-scene output format from Gemini API
- Store generated AI prompt in aiPrompt field

**Step 3: Generate Theme Configuration**
- Generate theme configuration including:
  - Color palette
  - Typography settings
  - Visual styling parameters
- Store theme configuration in themeConfig field

**Step 4: Generate Remotion Composition Code**
- Generate Remotion composition code following best practices:
  - Use AbsoluteFill for layout containers
  - Use Sequence for timeline-based animations
  - Use interpolate for smooth transitions
  - Use useCurrentFrame for frame-based logic
- Store composition code in remotionComposition field

**Step 5: Persist Data and Update Status**
- Use database transactions to ensure data consistency
- Update Project record with:
  - aiPrompt
  - themeConfig
  - remotionComposition
  - status (updated to reflect completion or failure)
- Implement error handling for each step
- Rollback transaction if any step fails

### 4.7 Background Job Processing

- Inngest handles long-running video generation tasks
- \"generate-remote-video\" function processes video generation requests asynchronously
- /api/inngest route serves as endpoint for Inngest function execution

## 5. Exceptions and Edge Cases

| Scenario | Handling |
|----------|----------|
| User submits empty prompt | Display validation message, prevent submission |
| User exceeds 2000 character limit | Display character count warning, prevent submission |
| User not logged in attempts to generate video | Redirect to registration/login page |
| No projects available to display | Show empty state message |
| Network error during submission | Display error message, allow retry |
| Database error during project creation | Display error message, allow retry |
| Invalid projectId in URL | Display error message or redirect to home |
| Inngest function execution failure | Log error, update project status to failed |
| Gemini API call failure | Log error, retry with exponential backoff, update status to failed if retries exhausted |
| Database transaction failure | Rollback transaction, log error, update status to failed |
| Invalid duration from Gemini API | Enforce 5-20s constraint, regenerate if out of range |
| Missing environment variables | Log error, prevent function execution |

## 6. Acceptance Criteria

1. User opens the landing page and sees the Header with logo, navigation, and appropriate right-side element based on login status
2. User views the Hero Section with heading, subtitle, and input area containing text prompt field (max 2000 characters), duration dropdown, aspect ratio toggle, and send button
3. User enters a text prompt (within 2000 characters), selects duration (e.g., 10s) and aspect ratio (e.g., 16:9)
4. User clicks send button, system creates a Project record with unique projectId in database, saves prompt/duration/aspectRatio/status
5. System navigates user to /project/[projectId] page displaying the Header, left sidebar with Chat and Theme tabs, and right content area with video display and progress indicator
6. User can switch between Chat tab (showing message input textarea fixed at bottom) and Theme tab (placeholder) in the left sidebar
7. User views the right content area showing video display area and step-by-step progress indicator with status labels
8. User can view projects section on home page showing either their own projects (if logged in) or other users' projects (if not logged in)
9. Developer accesses theme-rules.md file containing complete color theme and UI/UX design guidelines for Rizqm Motion
10. Developer verifies `remotion` and `@remotion/player` packages are installed in project dependencies
11. Developer confirms .env file contains GEMINI_API_KEY, IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT variables
12. Developer verifies inngest package is installed in project dependencies
13. Developer locates Inngest client configuration file with proper setup
14. Developer confirms /api/inngest route exists in server/index.ts and serves Inngest functions
15. Developer verifies \"generate-remote-video\" function implements 5-step sequential pipeline: retrieve project info, generate AI prompt via Gemini API (5-20s duration, scene-by-scene output), generate theme config, generate Remotion composition code (using AbsoluteFill, Sequence, interpolate, useCurrentFrame), persist data with transactions and error handling
16. Developer confirms Prisma Project schema includes aiPrompt, themeConfig, and remotionComposition fields

## 7. Out of Scope for Current Release

- Pricing page implementation
- Contact Us page implementation
- User profile management features
- Project editing or deletion functionality
- Video playback controls
- Project sharing capabilities
- Search or filter functionality for projects
- Pagination for projects display
- Video download functionality
- Advanced prompt suggestions or templates
- Multi-language support
- Dark mode toggle
- Chat tab message sending and AI response logic
- Theme tab customization functionality
- Backend logic for progress indicator status updates
- Inngest event triggering from project creation flow
- Inngest dashboard configuration
- Actual video rendering and export functionality
- ImageKit integration for asset management
- Video preview generation