import React from "react";
import PhysicsValidationLab from "./PhysicsValidationLab.jsx";

export default function Method({ features = {} }) {
  return (
    <main className="method physics-method-page">
      <PhysicsValidationLab />
      <section className="physics-method-intro">
        <div>
          <span className="physics-eyebrow">BUILT FOR REAL-WORLD EV TRAVEL</span>
          <h2>How VoltYatra makes its estimates</h2>
          <p>VoltYatra looks at the vehicle, the people and luggage onboard, the road, the journey speed, elevation changes and cabin cooling. It combines these details to estimate the energy needed for your trip.</p>
        </div>
        <div className="physics-method-points">
          <article><span>01</span><div><b>Understand the journey</b><p>Distance, speed, road type and elevation help describe the work your vehicle needs to do.</p></div></article>
          <article><span>02</span><div><b>Account for the vehicle and load</b><p>Your selected EV, passengers, luggage and air conditioning all affect estimated battery use.</p></div></article>
          <article><span>03</span><div><b>Learn from charger history</b><p>Recent station status and driver reports help estimate whether a charger is likely to be working and free.</p></div></article>
        </div>
        <details className="physics-method-technical">
          <summary>For technical reviewers: model assumptions and calculation approach</summary>
          <div className="physics-method-tech-content">
            <h3>Vehicle energy model</h3>
            <p>The model uses a longitudinal road-load approach. It accounts for rolling resistance, aerodynamic drag, road gradient, drivetrain efficiency, regenerative braking, auxiliary electrical loads and cabin air-conditioning demand. Vehicle mass includes the selected vehicle's reference mass, passenger allowance and luggage.</p>
            <div className="physics-formula-list">
              <code>F total = F rolling + F aerodynamic + F grade</code>
              <code>E traction = F total × distance ÷ drivetrain efficiency</code>
              <code>E trip = E traction + E AC + E auxiliary + E stop loss</code>
            </div>
            <h3>Charger reliability</h3>
            <p>Charger reliability is estimated with a Bayesian update. The network prior is updated using historical status and user reports. Report influence decreases with age, while report source affects its trust weight. Availability is estimated separately from whether the charger is operational.</p>
            <h3>Limitations</h3>
            <p>These are estimates, not guaranteed battery outcomes. Real consumption changes with wind, tyre pressure, traffic, driving behaviour, battery temperature, vehicle condition and the accuracy of station reports. Published-trip validation should be run against the supplied source dataset before claiming a measured accuracy threshold.</p>
          </div>
        </details>
      </section>
    </main>
  );
}
