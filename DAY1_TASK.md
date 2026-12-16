# Day 1 Task — Setup + Profiling

Goal today: app runs, CSV uploads, profile shows. Nothing more.

## Setup on your laptop (D: drive)

1. Create folder `D:\TalkToYourData` and put these project files in it.
2. Open terminal in that folder:
   ```
   pip install -r requirements.txt
   streamlit run app.py
   ```
3. Browser opens. Upload `data/sample_sales_dirty.csv`.
   You should see: "Loaded 147 rows and 4 columns" + table preview.
   Look at the mess: `Pune / pune / PUNE`, amounts like `₹13,422`,
   two date formats, some missing cities. That mess is the point.

## Your coding task (30–45 min)

Open `src/profiling.py` and implement `profile_dataframe(df)`.
Hints are inside the file. Logic first: you already know COUNT(*),
column names, missing counts from SQL — this is the same thinking
in pandas syntax.

Rules:
- Attempt it yourself first. Syntax lookup / asking AI is allowed,
  copy-pasting a full solution without predicting what it does is not.
- Then wire it into `app.py` where the TODO is, and show the profile
  on screen with `st.write(...)`.

## Checkpoint (explain to Ren, no looking)

1. What does profile_dataframe do? Input -> output?
2. Why does the app profile data before answering questions?
3. In the sample file, which problems did you spot with your own eyes?

## After checkpoint

- Fill the profiling card in CODE_MAP.md in your own words.
- Add 3 lines to LEARNING_LOG.md.
- Git commit: "Day 1: upload, preview, dataframe profiling"
