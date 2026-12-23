# Command Centre blank-screen fix

The previous Vehicle AI upgrade referenced the vehicle and simulation state variables
before declaring them. React therefore threw a ReferenceError when opening #command,
which blanked the entire app. This repair declares the five missing state hooks:
vehicle, scenario, simBattery, loadKg and acOn.

The vehicle illustration and scenario simulator markup already existed; the missing
state declarations prevented the page from rendering. This fix makes those controls
mount and respond. It does not claim a trained AI model: the scenario simulator remains
a transparent rule-based estimate.
