# TORCH UI Mock

**T-MSIS Outcome Review & Compliance Hub** - A high-fidelity UI mockup for managing Medicaid data quality submissions.

---

## What is TORCH?

TORCH is a web-based dashboard designed for state Medicaid agencies to:
- Monitor T-MSIS data submission status
- Review Data Quality (DQ) measure results
- Track compliance with CMS requirements
- Analyze quality trends over time

This is a **frontend mockup** with sample data for demonstration and design review purposes.

---

## How to Run This on Your Computer

### Prerequisites

You need to install **Node.js** (a program that runs JavaScript on your computer).

#### Step 1: Install Node.js

1. Go to [https://nodejs.org](https://nodejs.org)
2. Download the **LTS version** (the big green button on the left)
3. Run the installer and follow the prompts (just click "Next" through everything)
4. Restart your computer after installation

#### Step 2: Verify Installation

Open **Command Prompt** (search for "cmd" in Windows Start menu) and type:

```
node --version
```

You should see a version number like `v20.10.0`. If you see an error, restart your computer and try again.

---

### Running the Application

#### Step 1: Open Command Prompt

1. Press `Windows + R` on your keyboard
2. Type `cmd` and press Enter

#### Step 2: Navigate to the Project Folder

Copy and paste this command (replace with your actual path):

```
cd C:\Users\pradeep\TMSIS\Data-Flowboard\torch-ui-mock
```

#### Step 3: Install Dependencies (First Time Only)

Run this command to download all required files:

```
npm install
```

This may take a few minutes. Wait until you see the command prompt again.

#### Step 4: Start the Application

Run this command:

```
npm run dev
```

You should see something like:

```
VITE ready in 500 ms

  ➜  Local:   http://localhost:5000/
```

#### Step 5: Open in Your Browser

1. Open your web browser (Chrome, Edge, Firefox, etc.)
2. Go to: **http://localhost:5000**
3. You should see the TORCH dashboard!

---

## Stopping the Application

To stop the application, go back to the Command Prompt window and press:

```
Ctrl + C
```

Then type `Y` and press Enter when asked to terminate.

---

## Features

### Dashboard
- Submission deadline countdown
- Active processing status
- Critical alerts summary
- Quality score trends

### Submissions
- View all T-MSIS submissions
- Filter by Production/Test environment
- Track processing status in real-time
- Drill down into file-level details

### Submission Detail
- DQ Measures with pass/fail status
- File validation results
- Errant record viewer
- Historical measure trends
- Measure specifications (IMERSIS-level detail)

### Analytics
- Quality trends over time
- File-type breakdown
- Measure category analysis

### Help & Documentation
- Getting started guide
- SFTP configuration instructions
- DQ Measures reference (CMS V4 format)
- File types and naming conventions
- Data element dictionary

---

## T-MSIS File Types

| Code | Entity | Description |
|------|--------|-------------|
| ELG | E | Eligibility |
| CLT | L | Claims Long-Term Care |
| CIP | I | Claims Inpatient |
| COT | O | Claims Outpatient/Other |
| CRX | R | Claims Pharmacy |
| MCR | M | Managed Care |
| PRV | P | Provider |
| TPL | T | Third Party Liability |
| FTX | F | Financial Transactions |

---

## DQ Measure ID Format (CMS V4)

Measures use the official CMS display format:

```
EL-1-001-1
│  │  │   └── Version
│  │  └────── Measure Number
│  └───────── Topic
└──────────── Category (EL, ALL, EXP, FFS, MCR, MIS)
```

---

## Troubleshooting

### "npm is not recognized"
- Make sure Node.js is installed
- Restart your computer after installing Node.js
- Try opening a new Command Prompt window

### "Port 5000 is in use"
- The app will automatically try the next available port (5001, 5002, etc.)
- Check the terminal output for the actual URL

### Page won't load
- Make sure the `npm run dev` command is still running
- Check that you're using the correct URL from the terminal

---

## Tech Stack

- **React** - UI framework
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **shadcn/ui** - Component library
- **Recharts** - Charts and graphs
- **Wouter** - Routing
- **date-fns** - Date formatting

---

## Questions?

This is a mockup for design review. For questions about:
- **UI/UX feedback**: Contact the development team
- **T-MSIS requirements**: Refer to [CMS Data Guide V4](https://www.medicaid.gov/tmsis/dataguide/v4/)
- **DQ Measures**: See [CMS DQ Measures Catalog](https://www.medicaid.gov/tmsis/dataguide/v4/data-quality-measures/)
