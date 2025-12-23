"""
Data models for the Device Monitoring Dashboard backend
"""
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel
from datetime import datetime


class UploadedFile(BaseModel):
    id: str
    filename: str
    size: int
    uploaded_at: datetime
    status: Literal["uploaded", "processing", "processed", "error"]
    shift_duration: Optional[str] = "8hr"


class DeviceData(BaseModel):
    TagID: str
    Date: str
    Time: str
    LocationCell: str
    Events: int
    Sightings: int
    SightingRate: float
    EventsWithMeasFrom1Sensors: int
    EventsWithMeasFrom2Sensors: int
    EventsWithMeasFrom3Sensors: int
    EventsWithMeasFrom4Sensors: int
    EventsWithMeasFrom5Sensors: int
    EventsWithMeasFrom6Sensors: int
    EventsWithMeasFrom7Sensors: int
    EventsWithMeasFrom8Sensors: int
    EventsWithAnglesFrom0Sensors: int
    EventsWithAnglesFrom1Sensors: int
    EventsWithAnglesFrom2Sensors: int
    EventsWithAnglesFrom3Sensors: int
    EventsWithAnglesFrom4Sensors: int
    EventsWithAnglesFrom5Sensors: int
    EventsWithAnglesFrom6Sensors: int
    EventsWithAnglesFrom7Sensors: int
    EventsWithAnglesFrom8Sensors: int
    EventsWithTdoasFrom1Sensors: int
    EventsWithTdoasFrom2Sensors: int
    EventsWithTdoasFrom3Sensors: int
    EventsWithTdoasFrom4Sensors: int
    EventsWithTdoasFrom5Sensors: int
    EventsWithTdoasFrom6Sensors: int
    EventsWithTdoasFrom7Sensors: int
    EventsWithTdoasFrom8Sensors: int
    MeasurementDelayed: int
    TagShutdowns: int
    NoSightingsForAtLeast3s: int
    NoSightingsForAtLeast5s: int
    NoSightingsForAtLeast10s: int
    JumpsFurtherThan2m: int
    JumpsFurtherThan3m: int
    JumpsFurtherThan5m: int
    JumpsFurtherThan2mInX: int
    JumpsFurtherThan3mInX: int
    JumpsFurtherThan5mInX: int
    JumpsFurtherThan2mInY: int
    JumpsFurtherThan3mInY: int
    JumpsFurtherThan5mInY: int
    JumpsFurtherThan4mInXIn30s: int
    shift_duration_hours: Optional[int] = None


class ReportData(BaseModel):
    TagID: str
    DeviceID: str
    Date: str
    LocationCell: str
    Shift: str
    EventRate: float
    AvgSensorRecUWB: float  # Avg # Sensor rec. UWB
    TagShutdowns: int
    SightingRate: float
    AvgAOA: float  # Avg AOA
    AvgTDOA: float  # Avg TDOA
    Outages: str  # "OK" or "NOK" - gets color-coded directly
    GreaterThan5Secs: int  # > 5 secs - numeric value compared against thresholds
    GreaterThan10Secs: int  # > 10 secs - numeric value compared against thresholds  
    JumpsInX: str  # "OK" or "NOK" - gets color-coded directly
    GreaterThan3mInX: int  # > 3m in x
    GreaterThan5mInX: int  # > 5m in x
    JumpsInY: str  # "OK" or "NOK" - gets color-coded directly
    GreaterThan3mInY: int  # > 3m in y
    GreaterThan5mInY: int  # > 5m in y
    JumpsBackAndForth: int  # Jumps back&forth
    DurationHours: float  # Duration(h)

class DeviceMapping(BaseModel):
    tag_id: str
    device_id: str


class DeviceMappingRequest(BaseModel):
    tag_id: str
    device_id: str


class DeviceMappingResponse(BaseModel):
    tag_id: str
    device_id: str
    created_at: Optional[datetime] = None