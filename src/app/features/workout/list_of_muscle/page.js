import Image from 'next/image';
import Link from 'next/link';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Icon from '@/app/components/Icon';
import styles from '@/app/styles/list_of_muscle.module.css';
const groups=[["chest","Chest","chest.png","9 exercises"],["back","Back","arnolds_back_600x 1.png","9 exercises"],["shoulder","Shoulders","shoulder.png","9 exercises"],["biceps","Biceps","bicpes.png","4 exercises"],["triceps","Triceps","triceps-extensions0 1.png","4 exercises"],["leg","Legs","arnold-squats 1.png","4 exercises"],["core","Core","core.jpg","6 exercises"],["calf","Calves","calf.jpg","4 exercises"],["glutes","Glutes","Glutes.jpg","6 exercises"]];
export default function MuscleListPage() { return <div className={styles.pageWrapper}><Navbar /><main className={styles.pageContent}><span className="eyebrow">Movement, made simple</span><h1 className={styles.title}>Find your next workout.</h1><p className={styles.subtitle}>Choose a muscle group. Learn the movement. Make it part of your routine.</p><div className={styles.grid}>{groups.map(([id,title,image,count]) => <Link href={'/features/workout/list_of_exercise/list_of_'+id} className={styles.muscleCard} key={id}><div className={styles.imageWrapper}><Image src={'/assets/'+image} alt="" fill sizes="(max-width: 600px) 100vw, (max-width: 900px) 50vw, 33vw" /></div><div className={styles.cardInfo}><div><h2 className={styles.label}>{title}</h2><p>{count}</p></div><span><Icon name="arrowRight" size={19} /></span></div></Link>)}</div></main><Footer /></div>; }
