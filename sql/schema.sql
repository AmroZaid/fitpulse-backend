--
-- PostgreSQL database dump
--

\restrict TBlbbrOkzxSG5DCZiMEX31m1Kca3jG3wWVXfUCR9WalcmWCHbo1hGhYlsgYsEwE

-- Dumped from database version 18.7 (Ubuntu 18.7-0ubuntu0.26.04.1)
-- Dumped by pg_dump version 18.7 (Ubuntu 18.7-0ubuntu0.26.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: lift_status; Type: TYPE; Schema: public; Owner: fitpulse_admin
--

CREATE TYPE public.lift_status AS ENUM (
    'pending',
    'approved',
    'rejected'
);


ALTER TYPE public.lift_status OWNER TO fitpulse_admin;

--
-- Name: user_role; Type: TYPE; Schema: public; Owner: fitpulse_admin
--

CREATE TYPE public.user_role AS ENUM (
    'trainee',
    'coach',
    'admin'
);


ALTER TYPE public.user_role OWNER TO fitpulse_admin;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: ai_chat_logs; Type: TABLE; Schema: public; Owner: fitpulse_admin
--

CREATE TABLE public.ai_chat_logs (
    id integer NOT NULL,
    user_id integer NOT NULL,
    is_user_message boolean NOT NULL,
    message_content text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.ai_chat_logs OWNER TO fitpulse_admin;

--
-- Name: ai_chat_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: fitpulse_admin
--

CREATE SEQUENCE public.ai_chat_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ai_chat_logs_id_seq OWNER TO fitpulse_admin;

--
-- Name: ai_chat_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: fitpulse_admin
--

ALTER SEQUENCE public.ai_chat_logs_id_seq OWNED BY public.ai_chat_logs.id;


--
-- Name: competition_lifts; Type: TABLE; Schema: public; Owner: fitpulse_admin
--

CREATE TABLE public.competition_lifts (
    id integer NOT NULL,
    trainee_id integer NOT NULL,
    coach_id integer,
    lift_type character varying(100) NOT NULL,
    weight_lifted double precision NOT NULL,
    video_url character varying(255) NOT NULL,
    status public.lift_status DEFAULT 'pending'::public.lift_status NOT NULL,
    coach_feedback text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT competition_lifts_weight_lifted_check CHECK ((weight_lifted > (0)::double precision))
);


ALTER TABLE public.competition_lifts OWNER TO fitpulse_admin;

--
-- Name: competition_lifts_id_seq; Type: SEQUENCE; Schema: public; Owner: fitpulse_admin
--

CREATE SEQUENCE public.competition_lifts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.competition_lifts_id_seq OWNER TO fitpulse_admin;

--
-- Name: competition_lifts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: fitpulse_admin
--

ALTER SEQUENCE public.competition_lifts_id_seq OWNED BY public.competition_lifts.id;


--
-- Name: personal_rank_lifts; Type: TABLE; Schema: public; Owner: fitpulse_admin
--

CREATE TABLE public.personal_rank_lifts (
    id integer NOT NULL,
    trainee_id integer NOT NULL,
    lift_type character varying(100) NOT NULL,
    weight_lifted double precision NOT NULL,
    body_weight_at_time double precision NOT NULL,
    estimated_1rm double precision,
    rank_score double precision,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT personal_rank_lifts_body_weight_at_time_check CHECK ((body_weight_at_time > (0)::double precision)),
    CONSTRAINT personal_rank_lifts_weight_lifted_check CHECK ((weight_lifted > (0)::double precision))
);


ALTER TABLE public.personal_rank_lifts OWNER TO fitpulse_admin;

--
-- Name: personal_rank_lifts_id_seq; Type: SEQUENCE; Schema: public; Owner: fitpulse_admin
--

CREATE SEQUENCE public.personal_rank_lifts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.personal_rank_lifts_id_seq OWNER TO fitpulse_admin;

--
-- Name: personal_rank_lifts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: fitpulse_admin
--

ALTER SEQUENCE public.personal_rank_lifts_id_seq OWNED BY public.personal_rank_lifts.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: fitpulse_admin
--

CREATE TABLE public.users (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    email character varying(150) NOT NULL,
    password_hash character varying(255) NOT NULL,
    role public.user_role DEFAULT 'trainee'::public.user_role NOT NULL,
    current_weight double precision,
    height double precision,
    coach_id integer,
    subscription_end_date date,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.users OWNER TO fitpulse_admin;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: fitpulse_admin
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO fitpulse_admin;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: fitpulse_admin
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: workouts; Type: TABLE; Schema: public; Owner: fitpulse_admin
--

CREATE TABLE public.workouts (
    id integer NOT NULL,
    creator_id integer,
    trainee_id integer NOT NULL,
    title character varying(150) NOT NULL,
    exercises_json jsonb NOT NULL,
    is_completed boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.workouts OWNER TO fitpulse_admin;

--
-- Name: workouts_id_seq; Type: SEQUENCE; Schema: public; Owner: fitpulse_admin
--

CREATE SEQUENCE public.workouts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.workouts_id_seq OWNER TO fitpulse_admin;

--
-- Name: workouts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: fitpulse_admin
--

ALTER SEQUENCE public.workouts_id_seq OWNED BY public.workouts.id;


--
-- Name: ai_chat_logs id; Type: DEFAULT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.ai_chat_logs ALTER COLUMN id SET DEFAULT nextval('public.ai_chat_logs_id_seq'::regclass);


--
-- Name: competition_lifts id; Type: DEFAULT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.competition_lifts ALTER COLUMN id SET DEFAULT nextval('public.competition_lifts_id_seq'::regclass);


--
-- Name: personal_rank_lifts id; Type: DEFAULT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.personal_rank_lifts ALTER COLUMN id SET DEFAULT nextval('public.personal_rank_lifts_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: workouts id; Type: DEFAULT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.workouts ALTER COLUMN id SET DEFAULT nextval('public.workouts_id_seq'::regclass);


--
-- Name: ai_chat_logs ai_chat_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.ai_chat_logs
    ADD CONSTRAINT ai_chat_logs_pkey PRIMARY KEY (id);


--
-- Name: competition_lifts competition_lifts_pkey; Type: CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.competition_lifts
    ADD CONSTRAINT competition_lifts_pkey PRIMARY KEY (id);


--
-- Name: personal_rank_lifts personal_rank_lifts_pkey; Type: CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.personal_rank_lifts
    ADD CONSTRAINT personal_rank_lifts_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: workouts workouts_pkey; Type: CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.workouts
    ADD CONSTRAINT workouts_pkey PRIMARY KEY (id);


--
-- Name: ai_chat_logs ai_chat_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.ai_chat_logs
    ADD CONSTRAINT ai_chat_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: competition_lifts competition_lifts_coach_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.competition_lifts
    ADD CONSTRAINT competition_lifts_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: competition_lifts competition_lifts_trainee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.competition_lifts
    ADD CONSTRAINT competition_lifts_trainee_id_fkey FOREIGN KEY (trainee_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: personal_rank_lifts personal_rank_lifts_trainee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.personal_rank_lifts
    ADD CONSTRAINT personal_rank_lifts_trainee_id_fkey FOREIGN KEY (trainee_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: users users_coach_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: workouts workouts_creator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.workouts
    ADD CONSTRAINT workouts_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: workouts workouts_trainee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: fitpulse_admin
--

ALTER TABLE ONLY public.workouts
    ADD CONSTRAINT workouts_trainee_id_fkey FOREIGN KEY (trainee_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict TBlbbrOkzxSG5DCZiMEX31m1Kca3jG3wWVXfUCR9WalcmWCHbo1hGhYlsgYsEwE

