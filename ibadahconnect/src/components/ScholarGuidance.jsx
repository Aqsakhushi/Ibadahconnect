import bilalIsmail from '../assets/Sheikh Bilal Ismail.jpeg';
import alaaElsayed from '../assets/Sheikh Alaa elsayed.jpeg';
import yahyaIbrahim from '../assets/Sheikh Yahya Ibrahim.jpeg';
import navaidAziz from '../assets/Sheikh Navaid Aziz.jpeg';

const scholars = [
  {
    name: 'Sheikh Bilal Ismail',
    country: 'South Africa',
    image: bilalIsmail,
    source: 'https://www.youtube.com/results?search_query=Bilal+Ismail+Hajj+Badal+Umrah+Badal',
  },
  {
    name: 'Sheikh Alaa Elsayed',
    country: 'Canada',
    image: alaaElsayed,
    source: 'https://www.youtube.com/results?search_query=Alaa+Elsayed+Hajj+Badal+Umrah+Badal',
  },
  {
    name: 'Sheikh Yahya Ibrahim',
    country: 'Australia',
    image: yahyaIbrahim,
    source: 'https://www.youtube.com/results?search_query=Yahya+Ibrahim+Hajj+Badal+Umrah+Badal',
  },
  {
    name: 'Sheikh Navaid Aziz',
    country: 'Canada',
    image: navaidAziz,
    source: 'https://www.youtube.com/results?search_query=Navaid+Aziz+Hajj+Badal',
  },
];

const ScholarGuidance = () => (
  <section className="bg-[#f4f8f6] py-20 overflow-hidden">
    <style>{`
      @keyframes scholarFloat { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-7px) } }
      @keyframes scholarMarquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }
      @keyframes scholarIn { from { opacity: 0; transform: translateY(20px) } to { opacity: 1; transform: translateY(0) } }
      @keyframes goldPulse { 0%,100% { outline-color: rgba(212,175,55,.4) } 50% { outline-color: #d4af37 } }
      .scholar-track { animation: scholarMarquee 38s linear infinite; }
      .scholar-wrap:hover .scholar-track { animation-play-state: paused; }
      .scholar-card { animation: scholarFloat 4.5s ease-in-out infinite, scholarIn .8s ease backwards; }
      .scholar-card img {
        outline: 2px solid rgba(212,175,55,.4);
        outline-offset: 4px;
        animation: goldPulse 2.6s ease-in-out infinite;
        transition: transform .45s ease;
      }
      .scholar-card:hover img { transform: scale(1.08) rotate(2deg); }
      @media (prefers-reduced-motion: reduce) {
        .scholar-track, .scholar-card, .scholar-card img { animation: none; }
      }
    `}</style>
    <div className="max-w-6xl mx-auto px-6 text-center">
      <span className="inline-flex px-4 py-1.5 rounded-full bg-white border border-[#d4af37]/40 text-[#8a6d1a] text-[11px] font-extrabold tracking-[0.18em] uppercase">
        Scholar Guidance
      </span>
      <h2 className="mt-4 text-4xl font-extrabold text-[#14371e]" style={{ fontFamily: 'Amiri, serif' }}>
        Learn from Trusted Scholars
      </h2>
      <p className="text-[#68786f] max-w-2xl mx-auto mt-3">
        Watch public discussions and verify individual Hajj or Umrah Badal rulings with a qualified scholar familiar with your situation.
      </p>
    </div>
    <div className="scholar-wrap mt-10 overflow-hidden">
      <div className="scholar-track flex w-max px-6">
        {[...scholars, ...scholars].map((scholar, index) => (
          <a
            key={`${scholar.name}-${index}`}
            href={scholar.source}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Watch ${scholar.name} guidance on YouTube`}
            className="scholar-card w-[220px] sm:w-[240px] shrink-0 mr-5 bg-white border border-[#e1eae5] rounded-3xl p-5 text-center hover:border-[#d4af37] hover:shadow-xl transition-all"
            style={{ animationDelay: `${(index % scholars.length) * 180}ms` }}
          >
            <img
              src={scholar.image}
              alt={scholar.name}
              className="w-28 h-28 mx-auto rounded-full object-cover object-top border-4 border-white shadow-[0_8px_24px_rgba(15,61,20,.16)]"
            />
            <p className="mt-5 text-[10px] font-black tracking-[0.22em] text-[#9a7418] uppercase">Sheikh</p>
            <h3 className="mt-1 text-base font-extrabold text-[#14371e]">{scholar.name.replace('Sheikh ', '')}</h3>
            <p className="mt-1 text-xs font-bold text-[#68786f]">{scholar.country}</p>
            <span className="inline-flex mt-4 text-xs font-bold text-[#0d6b44]">Watch Guidance →</span>
          </a>
        ))}
      </div>
    </div>
  </section>
);

export default ScholarGuidance;
