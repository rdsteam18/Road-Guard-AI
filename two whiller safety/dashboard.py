import streamlit as st
import pandas as pd
import os

st.set_page_config(
    page_title="AI Smart Road Safety",
    page_icon="🚦",
    layout="wide"
)

st.title("🚦 AI SMART ROAD SAFETY SYSTEM")
st.subheader("Intelligent Pedestrian & Vehicle Safety Dashboard")

st.markdown("---")

file_path = "safety_events.csv"

if os.path.exists(file_path):
    df = pd.read_csv(file_path)
else:
    df = pd.DataFrame(columns=["Date", "Time", "Event"])

total_alerts = len(df)

col1, col2, col3 = st.columns(3)

with col1:
    st.metric("Total Safety Alerts", total_alerts)

with col2:
    st.metric("System Status", "ONLINE")

with col3:
    st.metric("AI Detection", "ACTIVE")

st.markdown("---")

st.subheader("📊 Safety Statistics")

if not df.empty:
    st.bar_chart(df["Date"].value_counts().sort_index())
else:
    st.info("No safety events recorded yet.")

st.markdown("---")

st.subheader("🚨 Safety Alert History")

if not df.empty:
    st.dataframe(df, use_container_width=True)

    csv_data = df.to_csv(index=False).encode("utf-8")

    st.download_button(
        "Download Safety Report",
        csv_data,
        "safety_report.csv",
        "text/csv"
    )
else:
    st.info("No alerts available.")

if st.button("🔄 Refresh Dashboard"):
    st.rerun()

st.markdown("---")
st.caption("AI-Based Smart Two-Wheeler and Pedestrian Safety Prototype")