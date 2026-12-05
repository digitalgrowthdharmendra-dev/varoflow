// The hero's one animated moment: a customer chat that turns into a deal
// on the pipeline. Pure CSS (see .demo .step in globals.css); reduced
// motion shows the finished state.
export function ChatDemo() {
  return (
    <figure className="demo" aria-label="Example: a WhatsApp enquiry becomes a deal in Varoflow">
      <div className="demo-top">
        <span className="avatar" aria-hidden="true">PS</span>
        <div>
          <div className="demo-who">Priya Sharma</div>
          <div className="demo-sub">Assigned to Rahul · Sales</div>
        </div>
      </div>
      <div className="thread">
        <p className="bubble in step">Hi, do you have the 6-seater dining set in teak? Need it before Diwali.<small>10:42</small></p>
        <p className="bubble out step">Yes, in stock in Pune. Delivery in 5 days. Sharing photos and the price now.<small>10:44 · Rahul</small></p>
        <p className="bubble in step">Looks perfect. Can I pay half now?<small>10:51</small></p>
        <p className="bubble out step">Of course. Here is your payment link for ₹24,500.<small>10:52 · Rahul</small></p>
        <div className="deal step">
          <span>Deal moved to Won</span>
          <span>₹49,000</span>
        </div>
      </div>
    </figure>
  );
}
