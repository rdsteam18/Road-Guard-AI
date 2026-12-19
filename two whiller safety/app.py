import streamlit as st
import cv2
import pandas as pd
import os
import threading
import winsound
from datetime import datetime
from ultralytics import YOLO
from streamlit_webrtc import webrtc_streamer, VideoProcessorBase, RTCConfiguration

# ---------------- PAGE CONFIG ----------------

st.set_page_config(
    page_title="RoadGuard AI",
    page_icon="🚦",
    layout="wide"
)

# ---------------- CUSTOM DESIGN ----------------

st.markdown("""
<style>
.stApp {
    background-color: #101827;
    color: white;
}
h1, h2, h3 {
    color: #38d9e8 !important;
}
[data-testid="stMetric"] {
    background: #1c2b40;
    padding: 18px;
    border-radius: 12px;
}
section[data-testid="stSidebar"] {
    background-color: #162337;
}
</style>
""", unsafe_allow_html=True)

# ---------------- GLOBAL DATA ----------------

LOG_FILE = "safety_events.csv"

data_lock = threading.Lock()

shared_data = {
    "persons": 0,
    "vehicles": 0,
    "alerts": 0,
    "risk": "WAITING",
    "events": []
}

vehicle_classes = {
    2: "CAR",
    3: "MOTORCYCLE",
    5: "BUS",
    7: "TRUCK"
}

# ---------------- MODEL ----------------

@st.cache_resource
def load_model():
    return YOLO("yolo11n.pt")

# ---------------- CSV ----------------

def save_event():
    now = datetime.now()

    file_exists = os.path.exists(LOG_FILE)

    with open(LOG_FILE, "a", newline="") as file:
        import csv
        writer = csv.writer(file)

        if not file_exists:
            writer.writerow(["Date", "Time", "Event"])

        writer.writerow([
            now.strftime("%Y-%m-%d"),
            now.strftime("%H:%M:%S"),
            "Potential Bounding Box Overlap"
        ])

# ---------------- CAMERA PROCESSOR ----------------

class RoadSafetyProcessor(VideoProcessorBase):

    def __init__(self):
        self.model = load_model()
        self.previous_risk = False
        self.tracker_lock = threading.Lock()

    def recv(self, frame):

        image = frame.to_ndarray(format="bgr24")

        with self.tracker_lock:

            results = self.model.track(
                image,
                persist=True,
                tracker="bytetrack.yaml",
                conf=0.35,
                verbose=False
            )

            result = results[0]

            persons = []
            vehicles = []

            for box in result.boxes:

                class_id = int(box.cls[0])
                coords = box.xyxy[0].cpu().numpy()

                if class_id == 0:
                    persons.append(coords)

                elif class_id in vehicle_classes:
                    vehicles.append(coords)

            risk_detected = False

            for person in persons:
                for vehicle in vehicles:

                    x1 = max(person[0], vehicle[0])
                    y1 = max(person[1], vehicle[1])
                    x2 = min(person[2], vehicle[2])
                    y2 = min(person[3], vehicle[3])

                    overlap = max(0, x2-x1) * max(0, y2-y1)

                    if overlap > 0:
                        risk_detected = True

            if risk_detected:
                risk = "POTENTIAL COLLISION WARNING"
                color = (0, 0, 255)
            else:
                risk = "ROAD CLEAR"
                color = (0, 255, 0)

            with data_lock:

                shared_data["persons"] = len(persons)
                shared_data["vehicles"] = len(vehicles)
                shared_data["risk"] = risk

                if risk_detected and not self.previous_risk:

                    shared_data["alerts"] += 1

                    save_event()

                    shared_data["events"].append({
                        "Time": datetime.now().strftime("%H:%M:%S"),
                        "Event": "Potential Bounding Box Overlap"
                    })

                    try:
                        winsound.Beep(1000, 300)
                    except:
                        pass

            self.previous_risk = risk_detected

            output = result.plot()

            cv2.putText(
                output,
                risk,
                (15, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                color,
                2
            )

            cv2.putText(
                output,
                f"PERSONS: {len(persons)}",
                (15, 80),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (255, 255, 0),
                2
            )

            cv2.putText(
                output,
                f"VEHICLES: {len(vehicles)}",
                (15, 115),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (255, 255, 0),
                2
            )

            return frame.from_ndarray(output, format="bgr24")


# ---------------- SIDEBAR ----------------

st.sidebar.title("🚦 ROADGUARD AI")

page = st.sidebar.radio(
    "NAVIGATION",
    [
        "🏠 Overview",
        "📹 Live Camera",
        "🚨 Collision Alerts",
        "📊 Analytics",
        "📜 Alert History",
        "📥 Reports",
        "ℹ️ About Project"
    ]
)

st.sidebar.markdown("---")
st.sidebar.success("AI APPLICATION READY")

# ---------------- OVERVIEW ----------------

if page == "🏠 Overview":

    st.title("🚦 ROADGUARD AI")
    st.subheader("Smart Two-Wheeler & Pedestrian Safety")

    st.markdown("---")

    col1, col2, col3 = st.columns(3)

    with data_lock:
        persons = shared_data["persons"]
        vehicles = shared_data["vehicles"]
        alerts = shared_data["alerts"]
        risk = shared_data["risk"]

    col1.metric("Pedestrians Detected", persons)
    col2.metric("Vehicles Detected", vehicles)
    col3.metric("Total Alerts", alerts)

    st.markdown("---")

    st.subheader("System Information")

    st.info("AI Engine: YOLO11n")
    st.info("Object Tracking: ByteTrack")
    st.info("Video Processing: OpenCV")
    st.info("Dashboard: Streamlit")

    st.subheader("Current Camera Status")
    st.warning("Open Live Camera section to start the camera.")

# ---------------- LIVE CAMERA ----------------

elif page == "📹 Live Camera":

    st.title("📹 LIVE AI CAMERA")

    st.write(
        "Allow camera permission in your browser to start AI detection."
    )

    ctx = webrtc_streamer(
        key="roadguard-camera",
        video_processor_factory=RoadSafetyProcessor,
        rtc_configuration=RTCConfiguration(
            {"iceServers": [{"urls": ["stun:stun.l.google.com:19302"]}]}
        ),
        media_stream_constraints={
            "video": True,
            "audio": False
        },
        async_processing=True
    )

    st.caption(
        "Keep this page open while testing the live detection."
    )

# ---------------- COLLISION ALERTS ----------------

elif page == "🚨 Collision Alerts":

    st.title("🚨 COLLISION ALERT MONITOR")

    with data_lock:
        risk = shared_data["risk"]
        alerts = shared_data["alerts"]

    if risk == "POTENTIAL COLLISION WARNING":
        st.error("⚠️ POTENTIAL COLLISION WARNING")
    else:
        st.success("ROAD CLEAR / NO BOX OVERLAP DETECTED")

    st.metric("Recorded Alert Events", alerts)

    st.warning(
        "This is an experimental bounding-box overlap warning, "
        "not a validated real-world collision prediction."
    )

# ---------------- ANALYTICS ----------------

elif page == "📊 Analytics":

    st.title("📊 SAFETY ANALYTICS")

    with data_lock:
        persons = shared_data["persons"]
        vehicles = shared_data["vehicles"]
        alerts = shared_data["alerts"]

    col1, col2, col3 = st.columns(3)

    col1.metric("Persons", persons)
    col2.metric("Vehicles", vehicles)
    col3.metric("Alerts", alerts)

    chart_data = pd.DataFrame({
        "Category": ["Persons", "Vehicles", "Alerts"],
        "Count": [persons, vehicles, alerts]
    })

    st.bar_chart(
        chart_data.set_index("Category")
    )

# ---------------- ALERT HISTORY ----------------

elif page == "📜 Alert History":

    st.title("📜 ALERT HISTORY")

    with data_lock:
        events = list(shared_data["events"])

    if os.path.exists(LOG_FILE):

        df = pd.read_csv(LOG_FILE)

        if not df.empty:
            st.dataframe(
                df,
                use_container_width=True
            )
        else:
            st.info("No alerts recorded.")

    else:
        st.info("No alert history available.")

# ---------------- REPORTS ----------------

elif page == "📥 Reports":

    st.title("📥 DOWNLOAD SAFETY REPORT")

    if os.path.exists(LOG_FILE):

        df = pd.read_csv(LOG_FILE)

        st.metric("Total Recorded Events", len(df))

        st.download_button(
            "Download CSV Report",
            df.to_csv(index=False).encode("utf-8"),
            "RoadGuard_Safety_Report.csv",
            "text/csv"
        )

    else:
        st.info("No report available yet.")

# ---------------- ABOUT ----------------

elif page == "ℹ️ About Project":

    st.title("ℹ️ ABOUT ROADGUARD AI")

    st.subheader(
        "AI-Based Smart Two-Wheeler and Pedestrian Safety System"
    )

    st.write("""
    RoadGuard AI is an experimental computer-vision prototype.

    It detects pedestrians and selected vehicle classes,
    tracks objects, demonstrates bounding-box overlap warnings,
    and records events for review.
    """)

    st.markdown("---")

    st.subheader("Technology Stack")

    st.write("""
    - Python
    - YOLO11n
    - OpenCV
    - ByteTrack
    - Streamlit
    - Pandas
    """)

    st.markdown("---")

    st.subheader("TEAM MEMBERS")

    st.write("1. DEVENDRA SINGH PARIHAR")
    st.write("Government Engineering College, Modasa")

    st.write("2. DEVDHAR SINGH RAJPUT")
    st.write("Indus University")

    st.markdown("---")

    st.caption(
        "Experimental prototype. Not certified for real-world road safety use."
    )