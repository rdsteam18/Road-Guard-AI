# AI-Based Smart Two-Wheeler and Pedestrian Safety System

## Project Overview
This project is an AI-based road safety prototype designed to detect pedestrians and vehicles using computer vision.

## Main Features
1. Pedestrian Detection
2. Vehicle Detection
3. AI Object Tracking
4. Potential Collision Warning Demo
5. Audio Warning
6. Safety Event Logging
7. Web Dashboard
8. CSV Safety Report

## Technologies Used
- Python
- YOLO11
- OpenCV
- Streamlit
- Pandas
- ByteTrack

## How to Run

### Step 1: Install Dependencies
```bash
python -m pip install ultralytics opencv-python streamlit pandas
```

### Step 2: Start AI Detection
```bash
python main.py
```

### Step 3: Start Dashboard
Open another terminal and run:
```bash
python -m streamlit run dashboard.py
```

## Project Objective
To demonstrate how artificial intelligence and computer vision can support pedestrian and two-wheeler road safety.

## Limitations
This is an experimental prototype. Collision warnings are based on bounding-box overlap and are not validated real-world collision predictions. It must not be used as an actual road safety device.