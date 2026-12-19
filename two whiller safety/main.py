from ultralytics import YOLO
import cv2
import winsound
import csv
import os
from datetime import datetime

print("AI SMART ROAD SAFETY SYSTEM STARTED")

model = YOLO("yolo11n.pt")
cap = cv2.VideoCapture(0)

if not cap.isOpened():
    print("Camera not found!")
    exit()

vehicle_classes = {
    2: "CAR",
    3: "MOTORCYCLE",
    5: "BUS",
    7: "TRUCK"
}

log_file = "safety_events.csv"

if not os.path.exists(log_file):
    with open(log_file, "w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["Date", "Time", "Event"])

previous_risk = False

while True:
    ret, frame = cap.read()

    if not ret:
        break

    results = model.track(
        frame,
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

        if not previous_risk:
            winsound.Beep(1000, 500)

            now = datetime.now()

            with open(log_file, "a", newline="") as file:
                writer = csv.writer(file)
                writer.writerow([
                    now.strftime("%Y-%m-%d"),
                    now.strftime("%H:%M:%S"),
                    "Potential Collision Warning"
                ])

    else:
        risk = "ROAD CLEAR"
        color = (0, 255, 0)

    previous_risk = risk_detected

    output = result.plot()

    cv2.putText(output, risk, (15, 40),
                cv2.FONT_HERSHEY_SIMPLEX, 0.7, color, 2)

    cv2.putText(output, f"PEDESTRIANS: {len(persons)}",
                (15, 80), cv2.FONT_HERSHEY_SIMPLEX,
                0.6, (255, 255, 0), 2)

    cv2.putText(output, f"VEHICLES: {len(vehicles)}",
                (15, 115), cv2.FONT_HERSHEY_SIMPLEX,
                0.6, (255, 255, 0), 2)

    cv2.imshow("AI SMART ROAD SAFETY SYSTEM", output)

    if cv2.waitKey(1) & 0xFF == ord('q'):
        break

cap.release()
cv2.destroyAllWindows()