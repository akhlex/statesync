# StateSync — Project Specification

## 1. Project Overview

**Project Name:** StateSync

**Tagline:** Websites That Resume Themselves.

**Project Type:** Cross-device, offline-first productivity workspace with intelligent state synchronization and reconstruction.

### Problem Statement

Modern web applications lose working context when users switch devices, lose connectivity, close browsers, encounter crashes or return after extended periods.

Traditional persistence mechanisms save application data but rarely reconstruct the complete working environment.

StateSync aims to solve this by creating a web application capable of capturing, synchronizing and reconstructing a user's operational state across devices.

The system should remember not just WHAT the user was working on, but HOW they were working on it.

### Core Objective

Develop a Notion-inspired productivity workspace integrated with an independent state synchronization and reconstruction engine.

The application must demonstrate:

- Automatic state capture.
- Local persistence and offline functionality.
- Cross-device synchronization.
- Conflict detection and resolution.
- Complete working-context reconstruction.
- Recovery of unfinished workflows.
- Version history and temporal state recovery.

---

## 2. Product Concept

Build a lightweight Notion-inspired productivity application called StateSync Workspace.

Users should be able to:

1. Create workspaces and projects.
2. Create nested pages.
3. Write and edit rich-text documents.
4. Organize content using editable blocks.
5. Create and manage tasks.
6. Use a Kanban board.
7. Track project progress.
8. Work offline.
9. Resume their work from another device.

The application itself is the demonstration environment for the StateSync engine.

Do not attempt to recreate all of Notion. Prioritize the functionality necessary to demonstrate state continuity.

---

## 3. Technology Stack

Use the following technologies.

### Frontend
- Next.js with App Router.
- TypeScript.
- Tailwind CSS.
- ShadCN UI.
- Zustand for application state management.
- TipTap for rich-text editing.

### Backend
- Supabase Authentication.
- Supabase PostgreSQL.
- Supabase Realtime.
- PostgreSQL JSONB for state snapshots and flexible document metadata.

### Local Persistence
- IndexedDB.
- Dexie.js as the IndexedDB abstraction layer.
- Service Workers for offline application availability.

### Synchronization
- Custom synchronization engine.
- Operation-based state synchronization.
- Version tracking and causal metadata.
- Field-level conflict resolution.
- Yjs can be integrated for concurrent rich-text editing where appropriate.

### Development
- ESLint.
- TypeScript strict mode.
- Modular architecture.
- Environment variables for secrets and configuration.

Use compatible, currently supported package versions. Do not introduce unnecessary dependencies.

---

## 4. Core System Architecture

The application must be divided into two independent layers.

### A. Productivity Workspace

Responsible for the actual user-facing application.

Modules:

- Workspace management.
- Project management.
- Nested page management.
- Rich-text document editor.
- Block management.
- Task management.
- Kanban board.
- Navigation and UI state.

### B. StateSync Engine

Responsible for application state continuity.

Modules:

1. State Capture Engine
2. Local Persistence Engine
3. Synchronization Engine
4. Conflict Resolution Engine
5. Recovery Engine
6. Workflow Manager
7. Version History Manager
8. Device Session Manager

The StateSync engine should be modular and reusable rather than tightly coupled to individual workspace components.

---

## 5. State Management Requirements

StateSync must capture more than document contents.

Organize application state into the following categories.

### 5.1 Document State

- Document contents.
- Block hierarchy.
- Block positions.
- Document metadata.
- Widget or attachment configuration.

### 5.2 UI State

- Active workspace.
- Active project.
- Currently selected page.
- Selected block.
- Cursor and text selection where recoverable.
- Scroll position.
- Open sidebar.
- Active tabs.
- Expanded and collapsed navigation elements.

### 5.3 Workflow State

- Current workflow stage.
- Completed workflow steps.
- Pending operations.
- Partially completed task creation.
- In-progress forms.
- Current task status.
- Task dependencies.

### 5.4 Temporary State

- Unsaved edits.
- Draft form values.
- Temporary calculations.
- Unsubmitted inputs.
- Other recoverable transient data.

### 5.5 Session Metadata

- User ID.
- Device ID.
- Session ID.
- Snapshot version.
- Last modification timestamp.
- Last synchronization timestamp.
- Pending operation count.
- Connectivity status.

Important: Do not attempt to serialize React component instances, DOM references, event handlers or arbitrary runtime objects.

Use explicitly defined, serializable state schemas and deterministic reconstruction functions.

Separate shared workspace data from personal UI and working-context data. One user's navigation state must not overwrite another user's personal context.

---

## 6. State Capture and Persistence

Implement automatic state capture whenever meaningful user interactions occur.

Examples:

- Creating a document.
- Editing a paragraph.
- Adding or deleting a block.
- Changing task status.
- Updating a task priority.
- Selecting a page.
- Opening a properties panel.
- Modifying an unfinished form.

Use a combination of:

- Event/operation logging.
- Periodic snapshots.
- IndexedDB persistence.
- Debounced capture for high-frequency UI changes.

Every operation should include:

- Unique operation ID.
- User ID.
- Device ID.
- Workspace ID.
- Operation type.
- Target entity ID.
- Operation payload.
- Base version.
- Timestamp.
- Causal or ordering metadata.

Operations must be idempotent. Replaying the same operation must not duplicate its effects.

Implement snapshot checkpoints to avoid replaying an indefinitely growing operation history.

Local changes must be persisted before relying on successful server synchronization.

---

## 7. Offline-First Functionality

The application must remain usable without an internet connection.

Implement:

1. IndexedDB storage for workspace data and pending operations.
2. Service Worker caching of the application shell and necessary static resources.
3. Offline connectivity detection.
4. A persistent local operation queue.
5. Automatic synchronization when connectivity returns.
6. A manual synchronization fallback.
7. Clear online, offline and synchronization status indicators.

Users must be able to continue editing documents and tasks while offline.

Never discard local operations merely because synchronization fails.

When the network becomes available, the system must reconcile local operations with the latest server state.

Do not rely exclusively on the browser's Background Sync API. Implement synchronization when the application regains focus or detects restored connectivity.

---

## 8. Cross-Device Synchronization

Implement synchronization between multiple authenticated devices belonging to the same user.

Example:

1. User opens StateSync on Laptop A.
2. User creates a document and modifies several tasks.
3. Laptop A loses connectivity.
4. User continues working offline.
5. User opens StateSync on Tablet B.
6. Tablet B retrieves the latest server-synchronized state.
7. Tablet B restores the latest available working context.
8. Laptop A reconnects.
9. Pending operations are synchronized.
10. Both devices converge to the reconciled state.

Use Supabase Realtime for update notifications and PostgreSQL as the authoritative persistent store.

Do not treat realtime notifications as the source of truth. Devices must be able to recover from missed notifications by fetching the latest server state.

---

## 9. Conflict Resolution

Implement a conflict-resolution system capable of identifying concurrent modifications.

Initial resolution strategies:

### Independent Changes

Automatically merge changes affecting different entities or independent fields.

### Same Entity, Different Properties

Perform field-level merging where safe.

### Same Property Modified Concurrently

Detect the conflict and preserve both competing values.

### Delete-versus-Edit

Do not silently discard either operation. Preserve the conflict for review.

### Personal UI State

Keep navigation and working context device/user-specific unless explicitly shared.

### Permissions

Always validate permissions against the authoritative backend before allowing recovery or modifications.

For collaborative document editing, evaluate Yjs and its CRDT capabilities.

Do not implement a naive last-write-wins strategy for all application state.

Provide a Conflict Center where users can:

- Inspect conflicting changes.
- See which device produced each change.
- Compare competing values.
- Select a resolution.
- Preserve the resolution in version history.

---

## 10. Recovery Engine

The recovery engine is the central feature of StateSync.

Implement a deterministic restoration pipeline.

1. Authenticate the user.
2. Identify the target workspace.
3. Retrieve the latest valid server snapshot.
4. Retrieve pending local operations where available.
5. Identify version differences.
6. Reconcile operations.
7. Detect unresolved conflicts.
8. Reconstruct document and task state.
9. Restore personal UI context.
10. Restore the unfinished workflow.
11. Revalidate permissions.
12. Display a recovery summary.

Recovery should be automatic after authentication, with an option to inspect the recovered state before resuming.

The system must adapt to different screen sizes. Restore logical UI context while allowing responsive layout changes.

Never automatically repeat external side-effecting operations whose completion status is uncertain.

---

## 11. Workflow Manager

Implement a workflow manager that can represent unfinished activities.

Example: Creating a project.

Stages:

1. Create project.
2. Enter project details.
3. Add tasks.
4. Assign tasks.
5. Set deadlines.
6. Review project.
7. Complete creation.

If the user interrupts the process at stage 4, StateSync should restore the form values, selected project, current stage and remaining workflow.

Support checkpoints and completion status for each stage.

---

## 12. Version History

Implement historical state snapshots.

Users should be able to:

- View previous snapshots.
- See when snapshots were created.
- Identify which device produced changes.
- Inspect previous document states.
- Compare versions.
- Restore an earlier state.

Restoration should create a new version rather than destructively overwriting historical records.

---

## 13. User Interface

Build a polished, modern productivity application.

### Main Layout

A three-part layout:

**Left Sidebar**
- Workspace selector.
- Project navigation.
- Nested pages.
- Tasks.
- Notes.
- Settings.

**Main Content**
- Rich-text editor.
- Document blocks.
- Task views.
- Kanban board.
- Project overview.

**Right Sidebar**
- Page properties.
- Task details.
- Comments or activity.
- Contextual information.

### Required Screens

1. Authentication.
2. Workspace overview.
3. Document editor.
4. Task management.
5. Kanban board.
6. Device manager.
7. StateSync monitor.
8. Conflict resolution center.
9. Version history.
10. Recovery interface.

### StateSync Monitor

Create a dedicated interface showing:

- Current device.
- Connected devices.
- Current synchronization status.
- Last synchronized version.
- Pending operations.
- Latest snapshot.
- Recovery history.

Include a clear indicator for Online, Offline, Synchronizing and Conflict Detected.

The interface should be visually polished, consistent and responsive.

Avoid excessive visual complexity.

---

## 14. Demonstration Requirements

The final application must support the following scenarios.

### Scenario A: Cross-Device Recovery

Edit a document on Laptop A, open Tablet B and reconstruct the latest synchronized state.

### Scenario B: Browser Crash

Close the browser unexpectedly and recover the last locally persisted state.

### Scenario C: Offline Editing

Disconnect from the internet, edit a document and create tasks. Verify that the changes remain available locally.

### Scenario D: Network Restoration

Reconnect and verify that pending operations synchronize correctly.

### Scenario E: Concurrent Modifications

Modify different properties on two devices and demonstrate automatic merging.

Modify the same property on both devices and demonstrate conflict detection.

### Scenario F: Workflow Recovery

Interrupt a partially completed task or project creation workflow and resume it from another device.

### Scenario G: Permission Changes

Revoke workspace access and verify that a previously cached session cannot bypass server-side authorization.

---

## 15. Database Design

Use PostgreSQL with appropriate relational structures.

Suggested tables:

- profiles
- workspaces
- workspace_members
- projects
- pages
- document_blocks
- tasks
- device_sessions
- state_snapshots
- state_operations
- conflicts
- recovery_history

Use JSONB for flexible state snapshots and structured operation payloads.

Use relational references and constraints for important entities.

Implement Supabase Row Level Security on all user-accessible tables.

Never rely exclusively on client-side authorization.

Create migrations for schema changes.

---

## 16. Development Priorities

Build the application incrementally.

### Phase 1: Application Foundation

- Set up Next.js and TypeScript.
- Configure Tailwind and ShadCN.
- Set up Supabase authentication.
- Create the main workspace layout.
- Implement projects, pages and tasks.

### Phase 2: Document Editing

- Integrate TipTap.
- Implement block-based editing.
- Add nested pages.
- Implement the Kanban board.
- Establish serializable application state schemas.

### Phase 3: State Capture

- Implement automatic state capture.
- Add IndexedDB and Dexie.
- Build the local operation queue.
- Implement snapshots.
- Restore state after browser reloads.

### Phase 4: Synchronization

- Integrate Supabase persistence.
- Implement device identification.
- Build synchronization APIs.
- Integrate Supabase Realtime.
- Test cross-device restoration.

### Phase 5: Offline Support

- Implement Service Workers.
- Support offline document editing.
- Queue local operations.
- Synchronize after connectivity restoration.

### Phase 6: Conflict Resolution

- Implement version tracking.
- Detect concurrent operations.
- Implement field-level merging.
- Build the Conflict Center.

### Phase 7: Advanced Recovery

- Implement workflow checkpoints.
- Restore unfinished forms.
- Add version history.
- Build recovery summaries.
- Implement permission revalidation.

### Phase 8: Final Demonstration

- Test all required scenarios.
- Add a device simulation/demo mode if needed.
- Improve the interface.
- Validate data integrity.
- Prepare the hackathon presentation.

---

## 17. Engineering Principles

Follow these rules throughout development:

1. Prioritize functionality and data integrity over visual complexity.
2. Use modular components and separation of concerns.
3. Keep the StateSync engine independent of the workspace UI.
4. Use TypeScript strict mode.
5. Define explicit interfaces and schemas for all state objects.
6. Never silently discard unsynchronized changes.
7. Never assume that the latest timestamp automatically represents the correct state.
8. Make synchronization operations idempotent.
9. Preserve historical snapshots.
10. Handle network failures gracefully.
11. Validate permissions on the server.
12. Avoid unnecessary dependencies and overengineering.
13. Keep the application usable on different screen sizes.
14. Add meaningful error handling and loading states.
15. Test recovery and synchronization independently from the UI.

---

## 18. Definition of Done

The project is considered functionally complete when:

- Users can create and edit workspaces, documents and tasks.
- Application state is automatically captured.
- Browser reloads do not destroy working context.
- The application remains functional offline.
- Local changes survive browser closure.
- Multiple devices can synchronize.
- Concurrent changes are detected and handled.
- Unfinished workflows can be reconstructed.
- UI context is restored where supported.
- Previous states can be inspected and recovered.
- Permissions are validated during recovery.
- The complete cross-device recovery demonstration works reliably.

---

## 19. Instructions to GitHub Copilot

Treat this document as the primary product and architecture specification.

Before implementing anything:

1. Inspect the existing repository structure.
2. Identify the existing dependencies and configuration.
3. Determine whether the project already contains application code.
4. Identify missing infrastructure.
5. Propose a clean folder structure.
6. Present an implementation plan divided into manageable stages.

Do not generate the entire application in one response.

Implement the application incrementally, starting with Phase 1.

For each phase:

- Explain the files being created or modified.
- Implement the functionality.
- Ensure TypeScript types are correct.
- Verify that existing functionality is not broken.
- Explain how to run and test the implementation.
- Identify any remaining limitations.

Do not use mock synchronization or simulated persistence as a substitute for actual functionality in the final implementation.

Demo simulation tools are acceptable as supplementary features, but the underlying persistence and synchronization mechanisms must be real.

When a feature is not yet implemented, clearly identify it instead of presenting a placeholder as completed functionality.

**Primary engineering objective: Build a reliable, reusable state continuity engine that allows a user to leave their working environment on one device and resume it on another without losing meaningful operational context.**