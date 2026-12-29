import React, { useState, useRef } from "react";

const testimonials = [
  {
    description:
      "I never realized how easy mobile detailing could be until I booked Applying Pressure in NYC. They’re prompt, professional, and left my car spotless. This is what mobile car detailing should be!",
    title: "Habiba",
    link: "https://maps.app.goo.gl/JedTNNLYdnpAH7n1A",
  },
  {
    description:
      "Applying Pressure Mobile Detailing is the go-to service for mobile detailing in New York City. They’re thorough and trustworthy, especially when it comes to ceramic coating applications. Highly recommended if you want your vehicle protected and shining!",
    title: "Abdallah",
    link: "https://maps.app.goo.gl/sRxdxy7zER4wvLsi7",
  },
  {
    description:
      "Applying Pressure Mobile Detailing is hands down the best New York mobile detailing service I’ve ever used. Their steam cleaning and interior cleaning made my car look brand new. If you’re looking for mobile detailing in NY that’s convenient and professional, this is the company to call!",
    title: "Marwan",
    link: "https://maps.app.goo.gl/fEnjn9WMncK4PY997",
  },
  {
    description:
      "Applying Pressure Mobile Detailing truly lives up to its name! I recently had them detail the interior of my car, and the results were nothing short of amazing. Every nook and cranny was meticulously cleaned, leaving my car looking and smelling brand new. Their team was professional, punctual, and brought all the necessary equipment right to my location in NYC, making the process incredibly convenient. If you’re in New York and need top-notch interior car detailing, I highly recommend Applying Pressure Mobile Detailing.",
    title: "Henry",
    link: "https://maps.app.goo.gl/Ecsegu2bsmzEUymv6",
  },
  {
    description:
      "I had such a great experience with Applying Pressure in Staten Island! They came right to my house, which was super convenient, and left my car looking brand new inside and out. The attention to detail was incredible, every corner was spotless, and the shine on the exterior was better than any car wash I’ve ever been to. If you’re looking for professional, reliable, and high-quality car detailing in Staten Island, I highly recommend them!",
    title: "Joudy",
    link: "https://maps.app.goo.gl/ppEGYxPYZAyNAvgq7",
  },
  {
    description:
      "Fantastic mobile detailing service from start to finish! They walked me through the ceramic coating process, explaining how it protects my car from acidic contaminants and UV damage. Five-star service from Applying Pressure Mobile Detailing in NYC!",
    title: "Bob",
    link: "https://maps.app.goo.gl/mtfzUf4vfGdMVizb8",
  },
  {
    description:
      "Wonderful experience! Was able to schedule within a couple of days of reaching out. We live in Manhattan and they had everything they needed to clean the car inside and out. It looks pristine. Super convenient, as they met us right outside of our apartment to do all the work. Omar and team communicated seamlessly throughout the experience. Would HIGHLY recommend. Great value for the experience",
    title: "Rachel",
    link: "https://maps.app.goo.gl/H66ys7S1kKrV45Vx7",
  },
  {
    description:
      "Phenomenal experience. Was able to be flexible and cater around busy rush-hour times. Trustworthy. I left my car keys with them in Manhattan and all belongings and detail details were kept in pristine condition. Interior detailing 10/10. Will definitely be using again. The car feels as if it is out the lot",
    title: "Mohammad",
    link: "https://maps.app.goo.gl/t4mXoJ4FijQETi7P9",
  },
  {
    description:
      "I got a full washdown with an interior. These guys are A1 no sauce. Brother Nate explained the whole detail in extreme detail before beginning the detail. And let me tell you he didn’t leave a single detail out. The flooring was so clean I could use it as a plate for my Shawarma. They even made a video with my car. It made me feel really special. Best mobile detailers In New York City.",
    title: "Mohamed",
    link: "https://maps.app.goo.gl/f1rXQJ91cJWM1dLz7",
  },
  {
    description:
      "I had an amazing experience with applying pressure NYC My car looks brand new after their detailing service-each inch, from the exterior shine to the spotless interior, was taking care with precision. The team was professional, friendly, and paid attention to every detail. Scheduling was easy, and they finish right on time. I highly recommend them to anyone looking for high quality car detailing service you will be definitely satisfied with the service Will definitely be returning!",
    title: "Michael",
    link: "https://maps.app.goo.gl/GRg83S6C8dU1Zs7a8",
  },
  {
    description:
      "I recently drove my new truck from New York to Canada for a skiing trip, and when I returned, it was completely covered—inside and out—in road salt. I knew a regular car wash wouldn’t cut it, so I searched for a quality mobile detailing service that could come to my office and came across Applying Pressure. I’m really glad I did.\n\nBooking was incredibly easy, and Mustafa was able to come out the very next day. He detailed my truck while I was working, which was unbelievably convenient. When he was finished, the truck looked spotless, like it had just rolled off the showroom floor. Excellent customer service and outstanding work. I’ll definitely be using them again and highly recommend their services.",
    title: "Lowrance",
    link: "https://maps.app.goo.gl/7xPaAWZMJchYaiCH8",
  },
  {
    description:
      "They came out to NJ to detail our car. They did a great job, and in a reasonable amount of time. Would call them again!",
    title: "Nick",
    link: "https://maps.app.goo.gl/j4Fda3BDK4DXLGn98",
  },
  {
    description:
      "Scheduling was a breeze easy communication and flexible appointment times that worked with my busy schedule. The team arrived on time and with all the necessary equipment to handle the job. They went above and beyond, paying attention to every detail of my car inside and out. My vehicle looked brand new after their full exterior wash, interior cleaning! I highly recommend Applying Pressure Mobile Detailing to anyone looking for a reliable, high-quality detailing service that comes straight to your door. Their attention to detail and excellent customer service make them a standout. I'll definitely be booking again!",
    title: "Abdo",
    link: "https://maps.app.goo.gl/RaXkZ7wZw7k21ZBp7",
  },
  {
    description:
      "I recently had my car detailed and ceramic coated at APPLYING PRESSURE, and I couldn't be happier with the results. The team was professional and meticulous, paying close attention to every nook and cranny of my vehicle. The ceramic coating was applied flawlessly, leaving a glossy, protective finish that made my car look better than new. Their attention to detail and commitment to quality is truly top-notch. I highly recommend their services to anyone looking to give their car a fresh, durable shine.",
    title: "Zaid",
    link: "https://maps.app.goo.gl/c5n3aAmjc6uSifWr5",
  },
  {
    description:
      "I had my Toyota RAV4 detailed by the team at Applying Pressure, and I’m seriously impressed. It was my first time hiring someone for a full interior detail, and they absolutely killed it. You can tell they take real pride in their work, every corner and surface was spotless, and the attention to detail was on point.\n\nThe car looks and smells amazing (not overbearing, just clean and fresh), and honestly feels brand new again. Super professional, friendly, and efficient team I’d highly recommend them to anyone thinking about getting their car detailed. Definitely earned a repeat customer here",
    title: "Johnattan",
    link: "https://maps.app.goo.gl/ZK74ARH6juVEdJkp6",
  },
  {
    description:
      "I had an incredible experience with Applying Pressure Mobile Detailing! Omar and Nathan were right on time, super professional, and really took their time with the details. I had leather seats that were discolored from clothing, and I honestly didn’t think they’d ever look the same again but after the cleaning, they looked brand new! I was so impressed with the results. The convenience of having them come to me made the whole process even better. If you’re looking for top-notch service, and a team who truly takes pride in their work, look no further. I’ll definitely be booking again!",
    title: "Daniella",
    link: "https://maps.app.goo.gl/pa6j4vruqQV9h4aDA",
  },
  {
    description:
      "The young man who came to do my detailing was very friendly, polite and professional. He originally estimated the job would take 2 hours but they were having difficulty getting the stains out of my seats with the shampoo and they actually spent 4 hours here because he shampooed them again. I appreciate that he was so dedicated to doing the best job he could. They did a very good, thorough job and I'm very pleased with the outcome. I was also very happy with the convenience of having the detailer come to me. It was easy to fit into my schedule and I wasn't stuck in a waiting room for hours. I would definitely use their service again to maintain my car.",
    title: "Christina",
    link: "https://maps.app.goo.gl/WQhW1so63DniVeL69",
  },
  {
    description:
      "Excellent work! They do an excellent job detailing and removing dog hair. They are professional from start to finish. They are worth the money.",
    title: "Andrea",
    link: "https://maps.app.goo.gl/Tgf1zxeEtiMivxyv9",
  },
  {
    description:
      "Applying Pressure exceeded my expectations. Did an interior clean on my Wrangler after rain damage. They restored my seats, treated water spots, and even identified hidden issues I wasn’t aware of. Their skill, professionalism, and attention to detail are unmatched. I highly recommend and will definitely be using them again",
    title: "Melissa",
    link: "https://maps.app.goo.gl/cV9Z4F9qVcfuxaKW8",
  },
  {
    description:
      "Got my seats & interior cleaned and before the job I wasn’t too hopeful because of how bad the stains & build up was. These guys not only were able to clean all the dirt & grime out of my seats but removed stains that had been there for years. The interior looks almost brand new & blew my expectations out of the water. 5 stars for sure.",
    title: "John",
    link: "https://maps.app.goo.gl/ucEvL8eGb3iaZq628",
  },
];

const TestimonialSlider = () => {
  const sliderRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  const startDrag = (e) => {
    setIsDragging(true);
    setStartX(e.pageX - sliderRef.current.offsetLeft);
    setScrollLeft(sliderRef.current.scrollLeft);
  };

  const stopDrag = () => {
    setIsDragging(false);
  };

  const drag = (e) => {
    if (!isDragging) return;
    e.preventDefault();
    const x = e.pageX - sliderRef.current.offsetLeft;
    const walk = (x - startX) * 3;
    sliderRef.current.scrollLeft = scrollLeft - walk;
  };

  const scrollByCard = (direction) => {
    const container = sliderRef.current;
    if (!container) return;

    const cards = container.querySelectorAll(".testimonial");
    if (!cards.length) return;

    const view = container.getBoundingClientRect();
    const viewLeft = view.left + container.clientLeft;
    const viewRight = viewLeft + container.clientWidth;
    let currentIndex = 0;
    let maxVisibleWidth = 0;

    cards.forEach((card, index) => {
      const { left, right } = card.getBoundingClientRect();
      const visibleWidth =
        Math.min(right, viewRight) - Math.max(left, viewLeft);
      if (visibleWidth > maxVisibleWidth) {
        maxVisibleWidth = visibleWidth;
        currentIndex = index;
      }
    });

    const target = cards[currentIndex + direction];
    if (!target) return;

    container.scrollTo({
      left:
        target.getBoundingClientRect().left -
        cards[0].getBoundingClientRect().left,
      behavior: "smooth",
    });
  };

  return (
    <div className="testimonial-slider-container">
      <h2 className="testimonial-title">Testimonials</h2>
      <button
        type="button"
        className="arrow prev"
        aria-label="Previous review"
        onClick={() => scrollByCard(-1)}
      >
        &#10094;
      </button>
      <div
        className="testimonial-slide"
        ref={sliderRef}
        onMouseDown={startDrag}
        onMouseLeave={stopDrag}
        onMouseUp={stopDrag}
        onMouseMove={drag}
      >
        {testimonials.map(({ title, description, link }) => (
          <div key={link} className="testimonial">
            <div className="triangle-corner top-left"></div>
            <div className="triangle-corner bottom-left"></div>
            <span className="testimonial-name">{title}</span>
            <br /> <br />
            <div
              className="star-rating"
              role="img"
              aria-label="5 out of 5 stars"
            >
              ★★★★★
            </div>
            <p className="description">{description}</p>
            <small className="post">
              <br />
              <a
                href={link}
                target="_blank"
                className="testimonial-link"
                rel="noopener noreferrer"
                aria-label={`Read ${title}'s full review on Google`}
              >
                Read Full Review
              </a>
            </small>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="arrow next"
        aria-label="Next review"
        onClick={() => scrollByCard(1)}
      >
        &#10095;
      </button>
    </div>
  );
};

export default TestimonialSlider;
