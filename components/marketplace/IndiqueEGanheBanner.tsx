import Link from "next/link";

export function IndiqueEGanheBanner({ className = "" }: { className?: string }) {
    return (
        <Link
            href="/institucional/indique-e-ganhe"
            prefetch={false}
            aria-label="Conheça o programa Indique e Ganhe da Dudit"
            className={`block w-full overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${className}`}
        >
            <img
                src="/images/banners/IndiqueEGanhe.webp"
                srcSet="/images/banners/IndiqueEGanhe-mobile.webp 750w, /images/banners/IndiqueEGanhe.webp 1400w"
                sizes="(max-width: 768px) 100vw, 1400px"
                alt="Indique a Dudit. Ganhe todo mês: seu amigo ganha 15 dias grátis e você recebe 20% de comissão recorrente."
                width={1400}
                height={200}
                loading="lazy"
                decoding="async"
                className="block h-auto w-full"
            />
        </Link>
    );
}
